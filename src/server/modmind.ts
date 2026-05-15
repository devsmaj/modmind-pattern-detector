import type { RedisClient } from '@devvit/web/server';
import { extractDomains, extractPhraseKeys, normalizeText, scoreContent } from '../shared/scoring';
import type { ContentSignal, ScoreDecision } from '../shared/types';
import { buildPatternContext, loadConfig, recordDecision } from './storage';

export async function scanAndRecord(
  redis: RedisClient,
  signal: ContentSignal,
): Promise<ScoreDecision> {
  const config = await loadConfig(redis);
  const normalized = normalizeText([signal.title, signal.body, signal.url].filter(Boolean).join(' '));
  const phraseKeys = extractPhraseKeys(normalized);
  const domains = extractDomains([signal.body, signal.url].filter(Boolean).join(' '));
  const context = await buildPatternContext(redis, phraseKeys, domains, signal.author);
  const decision = scoreContent(signal, context, config);
  await recordDecision(redis, decision);
  return decision;
}
