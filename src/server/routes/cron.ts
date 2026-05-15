import { redis } from '@devvit/web/server';
import { Hono } from 'hono';
import { getDashboardStats } from '../storage';

export const cron = new Hono();

cron.post('/daily-rollup', async (c) => {
  const stats = await getDashboardStats(redis);
  console.log('ModMind daily rollup', {
    scannedToday: stats.scannedToday,
    highRiskToday: stats.highRiskToday,
    falsePositives: stats.falsePositives,
    confirmedPatterns: stats.confirmedPatterns,
  });

  return c.json({ status: 'success' });
});
