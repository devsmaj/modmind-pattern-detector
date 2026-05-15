import { reddit, redis } from '@devvit/web/server';
import { Hono } from 'hono';
import { contentSignalFromPayload, sampleSignal } from '../devvitPayload';
import { scanAndRecord } from '../modmind';
import { getRecentDecisions, markFeedback } from '../storage';

export const menu = new Hono();

menu.post('/open-dashboard', async (c) => {
  try {
    const subreddit = await reddit.getCurrentSubreddit();
    const subredditName = subreddit.name;
    const post = await reddit.submitCustomPost({
      subredditName,
      title: 'ModMind Pattern Detector',
      entry: 'default',
      runAs: 'USER',
      userGeneratedContent: {
        text: 'ModMind Pattern Detector moderation dashboard.',
      },
      textFallback: {
        text: 'ModMind Pattern Detector moderation dashboard.',
      },
    });

    return c.json({
      navigateTo: `https://reddit.com/r/${subredditName}/comments/${post.id}`,
    });
  } catch (error) {
    console.error('Failed to create ModMind dashboard post', error);
    return c.json({ showToast: 'Could not create ModMind dashboard.' }, 400);
  }
});

menu.post('/rescan-item', async (c) => {
  const payload = await c.req.json().catch(() => ({}));
  const kind = payload.comment || payload.commentId ? 'comment' : 'post';
  const decision = await scanAndRecord(
    redis,
    Object.keys(payload).length ? contentSignalFromPayload(payload, kind, 'menu') : sampleSignal(),
  );

  return c.json({
    showToast: `ModMind score ${decision.score} (${decision.level}). ${decision.reasons[0]?.label ?? 'No risk signals'}.`,
  });
});

menu.post('/mark-false-positive', async (c) => {
  const decision = await latestDecision();
  if (!decision) return c.json({ showToast: 'No recent ModMind decision found.' }, 404);

  await markFeedback(redis, decision, 'false-positive');
  return c.json({ showToast: 'ModMind learned this pattern as a false positive.' });
});

menu.post('/mark-confirmed-pattern', async (c) => {
  const decision = await latestDecision();
  if (!decision) return c.json({ showToast: 'No recent ModMind decision found.' }, 404);

  await markFeedback(redis, decision, 'confirmed');
  return c.json({ showToast: 'ModMind marked this as a confirmed pattern.' });
});

async function latestDecision() {
  const [decision] = await getRecentDecisions(redis);
  return decision;
}
