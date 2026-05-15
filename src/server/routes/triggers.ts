import { redis } from '@devvit/web/server';
import { Hono } from 'hono';
import { contentSignalFromPayload } from '../devvitPayload';
import { scanAndRecord } from '../modmind';

export const triggers = new Hono();

triggers.post('/app-install', async (c) => {
  const payload = await c.req.json().catch(() => ({}));

  return c.json({
    status: 'success',
    message: `ModMind initialized (${payload.type ?? 'install'}).`,
  });
});

triggers.post('/post-submit', async (c) => {
  const payload = await c.req.json();
  const decision = await scanAndRecord(redis, contentSignalFromPayload(payload, 'post'));
  return c.json({ status: 'success', decision });
});

triggers.post('/comment-submit', async (c) => {
  const payload = await c.req.json();
  const decision = await scanAndRecord(redis, contentSignalFromPayload(payload, 'comment'));
  return c.json({ status: 'success', decision });
});

triggers.post('/automod-filter-post', async (c) => {
  const payload = await c.req.json();
  const decision = await scanAndRecord(redis, contentSignalFromPayload(payload, 'post'));
  return c.json({ status: 'success', decision, source: 'automoderator' });
});

triggers.post('/automod-filter-comment', async (c) => {
  const payload = await c.req.json();
  const decision = await scanAndRecord(redis, contentSignalFromPayload(payload, 'comment'));
  return c.json({ status: 'success', decision, source: 'automoderator' });
});
