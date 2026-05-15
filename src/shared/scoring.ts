import type {
  ContentSignal,
  ModMindConfig,
  PatternContext,
  RiskLevel,
  ScoreDecision,
  ScoreReason,
} from './types';
import { defaultConfig } from './types';

const WORD_SPLIT = /[^a-z0-9]+/i;
const URL_PATTERN = /\bhttps?:\/\/[^\s<>)]+/gi;
const INVITE_PATTERN = /\b(discord\.gg|t\.me|telegram|whatsapp|signal|cashapp|venmo)\b/i;
const URGENCY_PATTERN = /\b(urgent|limited time|act now|guaranteed|giveaway|airdrop|free money|risk[- ]?free)\b/i;

export function scoreContent(
  signal: ContentSignal,
  context: PatternContext = {},
  config: ModMindConfig = defaultConfig,
): ScoreDecision {
  const text = normalizeText([signal.title, signal.body, signal.url].filter(Boolean).join(' '));
  const domains = extractDomains([signal.body, signal.url].filter(Boolean).join(' '));
  const phraseKeys = extractPhraseKeys(text);
  const reasons: ScoreReason[] = [];

  addRepeatedPhraseReasons(reasons, phraseKeys, context, config);
  addRepeatedDomainReasons(reasons, domains, context, config);
  addWatchedPhraseReasons(reasons, text, config);
  addStructureReasons(reasons, signal, text, domains, config);
  addAuthorReasons(reasons, signal, context);
  addModeratorFeedbackReasons(reasons, phraseKeys, domains, context);

  const rawScore = reasons.reduce((sum, reason) => sum + reason.weight, 0);
  const score = clamp(rawScore, 0, 100);
  const level = riskLevel(score, config);

  return {
    id: signal.id,
    kind: signal.kind,
    author: signal.author,
    score,
    level,
    action: actionFor(level, config),
    reasons: reasons.sort((a, b) => b.weight - a.weight),
    normalizedText: text,
    phraseKeys,
    domains,
    createdAt: signal.createdAt,
    permalink: signal.permalink,
  };
}

export function normalizeText(value: string): string {
  return value
    .toLowerCase()
    .replace(URL_PATTERN, ' ')
    .replace(/&amp;/g, '&')
    .replace(/\s+/g, ' ')
    .trim();
}

export function extractPhraseKeys(text: string): string[] {
  const words = text
    .split(WORD_SPLIT)
    .map((word) => word.trim())
    .filter((word) => word.length > 2 && !STOP_WORDS.has(word));

  const phrases = new Set<string>();
  for (let size = 3; size <= 5; size += 1) {
    for (let index = 0; index <= words.length - size; index += 1) {
      const phrase = words.slice(index, index + size).join(' ');
      if (phrase.length >= 14) {
        phrases.add(phrase);
      }
    }
  }

  return [...phrases].slice(0, 30);
}

export function extractDomains(value: string): string[] {
  const matches = value.match(URL_PATTERN) ?? [];
  const domains = new Set<string>();

  for (const match of matches) {
    try {
      const parsed = new URL(match);
      const host = parsed.hostname.replace(/^www\./, '').toLowerCase();
      if (host) {
        domains.add(host);
      }
    } catch {
      continue;
    }
  }

  return [...domains];
}

function addRepeatedPhraseReasons(
  reasons: ScoreReason[],
  phraseKeys: string[],
  context: PatternContext,
  config: ModMindConfig,
): void {
  const phraseHits = context.phraseHits ?? {};
  const repeated = phraseKeys
    .map((phrase) => ({ phrase, count: phraseHits[phrase] ?? 0 }))
    .filter(({ count }) => count >= config.repeatedPhraseWindow)
    .sort((a, b) => b.count - a.count);

  if (repeated[0]) {
    reasons.push({
      code: 'repeated_phrase',
      label: 'Repeated phrase cluster',
      detail: `"${repeated[0].phrase}" appeared ${repeated[0].count} recent times.`,
      weight: Math.min(38, 18 + repeated[0].count * 4),
    });
  }
}

function addRepeatedDomainReasons(
  reasons: ScoreReason[],
  domains: string[],
  context: PatternContext,
  config: ModMindConfig,
): void {
  const trusted = new Set(config.trustedDomains.map((domain) => domain.toLowerCase()));
  const domainHits = context.domainHits ?? {};
  const repeated = domains
    .filter((domain) => !trusted.has(domain))
    .map((domain) => ({ domain, count: domainHits[domain] ?? 0 }))
    .filter(({ count }) => count >= config.repeatedDomainWindow)
    .sort((a, b) => b.count - a.count);

  if (repeated[0]) {
    reasons.push({
      code: 'domain_burst',
      label: 'Domain burst',
      detail: `${repeated[0].domain} appeared ${repeated[0].count} recent times.`,
      weight: Math.min(34, 14 + repeated[0].count * 5),
    });
  }
}

function addWatchedPhraseReasons(reasons: ScoreReason[], text: string, config: ModMindConfig): void {
  for (const phrase of config.watchedPhrases) {
    if (text.includes(phrase.toLowerCase())) {
      reasons.push({
        code: 'watched_phrase',
        label: 'Watched phrase',
        detail: `Matched "${phrase}".`,
        weight: 14,
      });
    }
  }
}

function addStructureReasons(
  reasons: ScoreReason[],
  signal: ContentSignal,
  text: string,
  domains: string[],
  config: ModMindConfig,
): void {
  const untrustedDomains = domains.filter(
    (domain) => !config.trustedDomains.includes(domain.toLowerCase()),
  );

  if (untrustedDomains.length >= 2) {
    reasons.push({
      code: 'multi_link',
      label: 'Multiple untrusted links',
      detail: `Found ${untrustedDomains.length} untrusted linked domains.`,
      weight: 16,
    });
  }

  if (INVITE_PATTERN.test(text) || INVITE_PATTERN.test(signal.url ?? '')) {
    reasons.push({
      code: 'off_platform',
      label: 'Off-platform contact',
      detail: 'Content asks users to move to chat, payment, or invite platforms.',
      weight: 16,
    });
  }

  if (URGENCY_PATTERN.test(text)) {
    reasons.push({
      code: 'urgency',
      label: 'Urgency or giveaway language',
      detail: 'Urgent, guaranteed, free-money, or giveaway language appeared.',
      weight: 12,
    });
  }

  if (signal.kind === 'post' && text.length < 40 && domains.length > 0) {
    reasons.push({
      code: 'thin_link_post',
      label: 'Thin link post',
      detail: 'Post has little context beyond a link.',
      weight: 10,
    });
  }
}

function addAuthorReasons(
  reasons: ScoreReason[],
  signal: ContentSignal,
  context: PatternContext,
): void {
  if (typeof context.authorRecentItems === 'number' && context.authorRecentItems >= 5) {
    reasons.push({
      code: 'author_velocity',
      label: 'Author velocity',
      detail: `${signal.author ?? 'This author'} posted ${context.authorRecentItems} recent items.`,
      weight: Math.min(20, context.authorRecentItems * 3),
    });
  }

  if (typeof signal.authorKarma === 'number' && signal.authorKarma < 10) {
    reasons.push({
      code: 'low_karma',
      label: 'Low karma author',
      detail: `Author karma is ${signal.authorKarma}.`,
      weight: 8,
    });
  }

  if (signal.authorCreatedAt) {
    const ageHours = (Date.now() - Date.parse(signal.authorCreatedAt)) / 36e5;
    if (Number.isFinite(ageHours) && ageHours < 48) {
      reasons.push({
        code: 'new_author',
        label: 'New author account',
        detail: `Author account appears under ${Math.ceil(ageHours)} hours old.`,
        weight: 10,
      });
    }
  }
}

function addModeratorFeedbackReasons(
  reasons: ScoreReason[],
  phraseKeys: string[],
  domains: string[],
  context: PatternContext,
): void {
  const confirmedSignals = new Set(context.confirmedSignals ?? []);
  const falsePositiveSignals = new Set(context.falsePositiveSignals ?? []);
  const signalKeys = [...phraseKeys, ...domains];

  if (signalKeys.some((key) => confirmedSignals.has(key))) {
    reasons.push({
      code: 'confirmed_by_mods',
      label: 'Previously confirmed',
      detail: 'Moderators previously marked a related pattern as confirmed.',
      weight: 20,
    });
  }

  if (signalKeys.some((key) => falsePositiveSignals.has(key))) {
    reasons.push({
      code: 'false_positive_memory',
      label: 'False-positive memory',
      detail: 'Moderators previously marked a related pattern as harmless.',
      weight: -18,
    });
  }
}

function riskLevel(score: number, config: ModMindConfig): RiskLevel {
  if (score >= config.criticalThreshold) return 'critical';
  if (score >= config.highThreshold) return 'high';
  if (score >= config.mediumThreshold) return 'medium';
  return 'low';
}

function actionFor(level: RiskLevel, config: ModMindConfig): ScoreDecision['action'] {
  if (config.observeOnly) return 'observe';
  if (level === 'critical') return 'urgent-review';
  if (level === 'high') return 'queue';
  if (level === 'medium') return 'flag';
  return 'observe';
}

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

const STOP_WORDS = new Set([
  'the',
  'and',
  'for',
  'are',
  'but',
  'you',
  'your',
  'with',
  'this',
  'that',
  'from',
  'have',
  'has',
  'was',
  'were',
  'will',
  'just',
  'can',
  'not',
  'all',
  'our',
]);
