import { describe, expect, it } from 'vitest';
import { scoreContent } from '../src/shared/scoring';
import { defaultConfig, type ContentSignal } from '../src/shared/types';

const baseSignal: ContentSignal = {
  id: 't3_example',
  kind: 'post',
  subreddit: 'modmindtest',
  author: 'example_user',
  title: 'Weekly thread',
  body: 'Normal community discussion with enough context for users.',
  createdAt: new Date('2026-05-15T00:00:00Z').toISOString(),
  source: 'sample',
};

describe('scoreContent', () => {
  it('keeps ordinary content low risk', () => {
    const decision = scoreContent(baseSignal);

    expect(decision.level).toBe('low');
    expect(decision.score).toBe(0);
    expect(decision.reasons).toEqual([]);
  });

  it('raises repeated phrase and domain bursts', () => {
    const signal: ContentSignal = {
      ...baseSignal,
      title: 'Limited time giveaway',
      body: 'Claim this limited time giveaway now at https://not-trusted.example/deal and DM me.',
      url: 'https://not-trusted.example/deal',
    };

    const decision = scoreContent(signal, {
      phraseHits: {
        'limited time giveaway': 7,
      },
      domainHits: {
        'not-trusted.example': 5,
      },
    });

    expect(decision.level).toBe('critical');
    expect(decision.reasons.map((reason) => reason.code)).toContain('repeated_phrase');
    expect(decision.reasons.map((reason) => reason.code)).toContain('domain_burst');
  });

  it('uses observe mode to avoid enforcement while moderators tune thresholds', () => {
    const decision = scoreContent(
      {
        ...baseSignal,
        body: 'free crypto airdrop act now telegram https://coin.example',
        url: 'https://coin.example',
        authorKarma: 1,
      },
      {
        domainHits: {
          'coin.example': 10,
        },
      },
      {
        ...defaultConfig,
        observeOnly: true,
      },
    );

    expect(decision.score).toBeGreaterThanOrEqual(defaultConfig.highThreshold);
    expect(decision.action).toBe('observe');
  });

  it('can escalate when observe mode is disabled', () => {
    const decision = scoreContent(
      {
        ...baseSignal,
        body: 'free crypto airdrop act now telegram https://coin.example',
        url: 'https://coin.example',
      },
      {
        domainHits: {
          'coin.example': 10,
        },
      },
      {
        ...defaultConfig,
        observeOnly: false,
      },
    );

    expect(['queue', 'urgent-review']).toContain(decision.action);
  });
});
