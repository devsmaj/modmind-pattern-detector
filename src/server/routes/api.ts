import { redis } from '@devvit/web/server';
import { Hono } from 'hono';
import type { ModMindConfig } from '../../shared/types';
import { defaultConfig } from '../../shared/types';
import { sampleSignal } from '../devvitPayload';
import { scanAndRecord } from '../modmind';
import { getDashboardStats, loadConfig, saveConfig } from '../storage';

export const api = new Hono();

api.get('/dashboard', async (c) => {
  const stats = await getDashboardStats(redis);
  return c.json(stats);
});

api.post('/sample-scan', async (c) => {
  const decision = await scanAndRecord(redis, sampleSignal());
  return c.json(decision);
});

api.get('/config', async (c) => {
  return c.json(await loadConfig(redis));
});

api.post('/config', async (c) => {
  const body = (await c.req.json()) as Partial<ModMindConfig>;
  const current = await loadConfig(redis);
  const next: ModMindConfig = {
    ...current,
    ...body,
    mediumThreshold: numberOr(current.mediumThreshold, body.mediumThreshold),
    highThreshold: numberOr(current.highThreshold, body.highThreshold),
    criticalThreshold: numberOr(current.criticalThreshold, body.criticalThreshold),
    repeatedPhraseWindow: numberOr(current.repeatedPhraseWindow, body.repeatedPhraseWindow),
    repeatedDomainWindow: numberOr(current.repeatedDomainWindow, body.repeatedDomainWindow),
    trustedDomains: stringListOr(current.trustedDomains, body.trustedDomains),
    watchedPhrases: stringListOr(current.watchedPhrases, body.watchedPhrases),
  };

  await saveConfig(redis, next);
  return c.json(next);
});

api.post('/config/reset', async (c) => {
  await saveConfig(redis, defaultConfig);
  return c.json(defaultConfig);
});

function numberOr(fallback: number, value: unknown): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : fallback;
}

function stringListOr(fallback: string[], value: unknown): string[] {
  if (!Array.isArray(value)) return fallback;
  return value.filter((item) => typeof item === 'string' && item.trim()).map((item) => item.trim());
}
