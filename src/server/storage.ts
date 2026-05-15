import type { RedisClient } from '@devvit/web/server';
import type {
  DashboardStats,
  ModMindConfig,
  PatternContext,
  ScoreDecision,
} from '../shared/types';
import { defaultConfig } from '../shared/types';

const CONFIG_KEY = 'modmind:config';
const RECENT_DECISIONS_KEY = 'modmind:recent-decisions';
const FALSE_POSITIVES_KEY = 'modmind:false-positives';
const CONFIRMED_KEY = 'modmind:confirmed-patterns';
const MAX_RECENT = 40;

export async function loadConfig(redis: RedisClient): Promise<ModMindConfig> {
  const raw = await redis.get(CONFIG_KEY);
  if (!raw) return defaultConfig;

  try {
    return {
      ...defaultConfig,
      ...(JSON.parse(raw) as Partial<ModMindConfig>),
    };
  } catch {
    return defaultConfig;
  }
}

export async function saveConfig(redis: RedisClient, config: ModMindConfig): Promise<void> {
  await redis.set(CONFIG_KEY, JSON.stringify(config));
}

export async function buildPatternContext(
  redis: RedisClient,
  phraseKeys: string[],
  domains: string[],
  author?: string,
): Promise<PatternContext> {
  const phraseHitsEntries = await Promise.all(
    phraseKeys.map(async (phrase) => [phrase, await numberValue(redis, phraseKey(phrase))] as const),
  );
  const domainHitsEntries = await Promise.all(
    domains.map(async (domain) => [domain, await numberValue(redis, domainKey(domain))] as const),
  );

  const [authorRecentItems, confirmedSignals, falsePositiveSignals] = await Promise.all([
    author ? numberValue(redis, authorKey(author)) : Promise.resolve(0),
    readJsonArray(redis, CONFIRMED_KEY),
    readJsonArray(redis, FALSE_POSITIVES_KEY),
  ]);

  return {
    phraseHits: Object.fromEntries(phraseHitsEntries),
    domainHits: Object.fromEntries(domainHitsEntries),
    authorRecentItems,
    confirmedSignals,
    falsePositiveSignals,
  };
}

export async function recordDecision(redis: RedisClient, decision: ScoreDecision): Promise<void> {
  const today = dayKey(new Date());
  const multi = [
    redis.incrBy(`modmind:stats:${today}:scanned`, 1),
    redis.zAdd(RECENT_DECISIONS_KEY, {
      member: JSON.stringify(decision),
      score: Date.parse(decision.createdAt) || Date.now(),
    }),
    ...decision.phraseKeys.map((phrase) => redis.incrBy(phraseKey(phrase), 1)),
    ...decision.domains.map((domain) => redis.incrBy(domainKey(domain), 1)),
  ];

  if (decision.level === 'medium') {
    multi.push(redis.incrBy(`modmind:stats:${today}:medium`, 1));
  }

  if (decision.level === 'high' || decision.level === 'critical') {
    multi.push(redis.incrBy(`modmind:stats:${today}:high`, 1));
  }

  if (decision.author) {
    multi.push(redis.incrBy(authorKey(decision.author), 1));
  }

  await Promise.all(multi);
  await trimRecentDecisions(redis);
}

export async function markFeedback(
  redis: RedisClient,
  decision: ScoreDecision,
  kind: 'false-positive' | 'confirmed',
): Promise<void> {
  const key = kind === 'false-positive' ? FALSE_POSITIVES_KEY : CONFIRMED_KEY;
  const today = dayKey(new Date());
  const existing = new Set(await readJsonArray(redis, key));

  for (const signal of [...decision.phraseKeys.slice(0, 5), ...decision.domains]) {
    existing.add(signal);
  }

  await Promise.all([
    redis.set(key, JSON.stringify([...existing].slice(-200))),
    redis.incrBy(`modmind:stats:${today}:${kind === 'false-positive' ? 'false' : 'confirmed'}`, 1),
  ]);
}

export async function getDashboardStats(redis: RedisClient): Promise<DashboardStats> {
  const today = dayKey(new Date());
  const [config, scannedToday, highRiskToday, mediumRiskToday, falsePositives, confirmedPatterns] =
    await Promise.all([
      loadConfig(redis),
      numberValue(redis, `modmind:stats:${today}:scanned`),
      numberValue(redis, `modmind:stats:${today}:high`),
      numberValue(redis, `modmind:stats:${today}:medium`),
      numberValue(redis, `modmind:stats:${today}:false`),
      numberValue(redis, `modmind:stats:${today}:confirmed`),
    ]);

  const recentDecisions = await getRecentDecisions(redis);

  return {
    scannedToday,
    highRiskToday,
    mediumRiskToday,
    falsePositives,
    confirmedPatterns,
    topDomains: topCountsFromDecisions(recentDecisions, 'domains'),
    topPhrases: topCountsFromDecisions(recentDecisions, 'phraseKeys').map(({ domain, count }) => ({
      phrase: domain,
      count,
    })),
    recentDecisions,
    config,
  };
}

export async function getRecentDecisions(redis: RedisClient): Promise<ScoreDecision[]> {
  const rawItems = await redis.zRange(RECENT_DECISIONS_KEY, 0, MAX_RECENT - 1, {
    by: 'rank',
    reverse: true,
  });

  return rawItems.flatMap(({ member }) => {
    try {
      return [JSON.parse(member) as ScoreDecision];
    } catch {
      return [];
    }
  });
}

async function readJsonArray(redis: RedisClient, key: string): Promise<string[]> {
  const raw = await redis.get(key);
  if (!raw) return [];

  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter((item) => typeof item === 'string') : [];
  } catch {
    return [];
  }
}

async function numberValue(redis: RedisClient, key: string): Promise<number> {
  const raw = await redis.get(key);
  const value = Number(raw ?? 0);
  return Number.isFinite(value) ? value : 0;
}

function topCountsFromDecisions(
  decisions: ScoreDecision[],
  field: 'domains' | 'phraseKeys',
): Array<{ domain: string; count: number }> {
  const counts = new Map<string, number>();

  for (const decision of decisions) {
    for (const value of decision[field]) {
      counts.set(value, (counts.get(value) ?? 0) + 1);
    }
  }

  return [...counts.entries()]
    .map(([domain, count]) => ({ domain, count }))
    .sort((a, b) => b.count - a.count)
    .slice(0, 6);
}

async function trimRecentDecisions(redis: RedisClient): Promise<void> {
  const total = await redis.zCard(RECENT_DECISIONS_KEY);
  if (total > MAX_RECENT) {
    await redis.zRemRangeByRank(RECENT_DECISIONS_KEY, 0, total - MAX_RECENT - 1);
  }
}

function dayKey(date: Date): string {
  return date.toISOString().slice(0, 10);
}

function phraseKey(phrase: string): string {
  return `modmind:phrase:${phrase}`;
}

function domainKey(domain: string): string {
  return `modmind:domain:${domain}`;
}

function authorKey(author: string): string {
  return `modmind:author:${author.toLowerCase()}`;
}
