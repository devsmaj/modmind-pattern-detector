# ModMind Pattern Detector

ModMind is a Reddit Devvit moderation app for spotting repeated content patterns before they become a full queue fire. It watches new posts and comments, scores them against subreddit-local signals, and gives moderators a clear dashboard of why something looks risky.

## Hackathon fit

Built for the Reddit Mod Tools and Migrated Apps Hackathon, ModMind targets the **Best New Mod Tool** category.

Moderators often lose time to waves of almost-identical spam, repost rings, brigading prompts, and repeated link drops. AutoModerator is great for known rules, but many harmful bursts are contextual: the same phrase, domain, or author behavior becomes suspicious only when it appears repeatedly in a short window. ModMind fills that gap with a subreddit-local pattern memory.

## What it does

- Scores new posts and comments from Devvit triggers.
- Detects repeated phrases, domains, link-heavy submissions, urgency/scam language, low-context posts, and risky author/account signals when provided by the trigger payload.
- Stores scan decisions, counters, recent events, and moderator configuration in Redis.
- Exposes a moderator dashboard as a Devvit custom post.
- Adds mod menu actions for opening the dashboard, rescanning the current item, marking false positives, and marking confirmed patterns.
- Includes a pure TypeScript scoring engine with tests so the core behavior can be verified outside Reddit.

## Why communities would use it

Good target communities:

- r/AskModerators or r/modhelp-style support communities: repeated scam/support phrases and suspicious domains can be surfaced quickly.
- Marketplace, local, or giveaway subreddits: repeated urgency and off-platform link patterns waste moderator time.
- Large hobby communities: repost rings and repeated promotional comments often appear across many threads before a static rule exists.

Expected impact:

- Less manual searching for repeated spam text.
- Faster triage because every scan includes human-readable reasons.
- Safer rollout because mods can run in observe mode before enabling stricter thresholds.

## Project structure

```text
src/client/        Devvit web dashboard
src/server/        Hono server, Devvit internal routes, Redis persistence
src/shared/        Shared API contracts and pure scoring engine
tests/             Vitest coverage for the scoring engine
devvit.json        Reddit Developer Platform configuration
```

## Local development

```bash
npm install
npm run test
npm run build
```

To playtest on Reddit:

```bash
npm run login
npm run dev
```

Set `DEVVIT_SUBREDDIT` to your test community or edit the `dev.subreddit` value in `devvit.json`.

## Submission notes

**App listing:** Add the developer.reddit.com listing URL after upload.

**Tool overview:** ModMind scans new posts and comments, builds subreddit-local pattern history, and shows moderators the highest-risk repeated content patterns with reasons and suggested actions. Moderators can configure thresholds, review recent scans, mark false positives, and confirm patterns from menu actions.

**Project impact:** ModMind is useful for communities that see repeated spam, off-platform scams, repost campaigns, giveaway abuse, marketplace fraud, or coordinated low-effort comment waves. It saves time by explaining suspicious clusters instead of requiring moderators to manually compare queue items.