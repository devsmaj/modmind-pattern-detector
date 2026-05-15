import type { ContentSignal } from '../shared/types';

type UnknownRecord = Record<string, any>;

export function contentSignalFromPayload(
  payload: UnknownRecord,
  kind: ContentSignal['kind'],
  source: ContentSignal['source'] = 'trigger',
): ContentSignal {
  const candidate = payload.post ?? payload.comment ?? payload.data ?? payload;
  const id =
    stringValue(candidate.id) ??
    stringValue(candidate.name) ??
    stringValue(payload.id) ??
    `${kind}-${Date.now()}`;

  return {
    id,
    kind,
    subreddit:
      stringValue(candidate.subredditName) ??
      stringValue(candidate.subreddit) ??
      stringValue(payload.subredditName) ??
      'unknown',
    author:
      stringValue(candidate.authorName) ??
      stringValue(candidate.author) ??
      stringValue(payload.authorName) ??
      undefined,
    title: stringValue(candidate.title),
    body: stringValue(candidate.body) ?? stringValue(candidate.selftext) ?? stringValue(candidate.text),
    url: stringValue(candidate.url),
    permalink: stringValue(candidate.permalink),
    createdAt: stringValue(candidate.createdAt) ?? new Date().toISOString(),
    authorCreatedAt: stringValue(candidate.authorCreatedAt),
    authorKarma: numberValue(candidate.authorKarma),
    reports: numberValue(candidate.reports),
    source,
  };
}

export function sampleSignal(): ContentSignal {
  return {
    id: `sample-${Date.now()}`,
    kind: 'post',
    subreddit: 'modmindtest',
    author: 'sample_user',
    title: 'Limited time giveaway',
    body: 'Claim this limited time giveaway now. DM me on telegram for the link: https://coins.example/deal',
    url: 'https://coins.example/deal',
    createdAt: new Date().toISOString(),
    authorKarma: 3,
    source: 'sample',
  };
}

function stringValue(value: unknown): string | undefined {
  return typeof value === 'string' && value.trim() ? value.trim() : undefined;
}

function numberValue(value: unknown): number | undefined {
  if (typeof value === 'number' && Number.isFinite(value)) return value;
  if (typeof value === 'string' && value.trim()) {
    const parsed = Number(value);
    return Number.isFinite(parsed) ? parsed : undefined;
  }
  return undefined;
}
