export type ContentKind = 'post' | 'comment';

export type RiskLevel = 'low' | 'medium' | 'high' | 'critical';

export type ModMindConfig = {
  observeOnly: boolean;
  mediumThreshold: number;
  highThreshold: number;
  criticalThreshold: number;
  repeatedPhraseWindow: number;
  repeatedDomainWindow: number;
  trustedDomains: string[];
  watchedPhrases: string[];
};

export type PatternContext = {
  phraseHits?: Record<string, number>;
  domainHits?: Record<string, number>;
  authorRecentItems?: number;
  confirmedSignals?: string[];
  falsePositiveSignals?: string[];
};

export type ContentSignal = {
  id: string;
  kind: ContentKind;
  subreddit: string;
  author?: string;
  title?: string;
  body?: string;
  url?: string;
  permalink?: string;
  createdAt: string;
  authorCreatedAt?: string;
  authorKarma?: number;
  reports?: number;
  source: 'trigger' | 'menu' | 'sample';
};

export type ScoreReason = {
  code: string;
  label: string;
  detail: string;
  weight: number;
};

export type ScoreDecision = {
  id: string;
  kind: ContentKind;
  author?: string;
  score: number;
  level: RiskLevel;
  action: 'observe' | 'flag' | 'queue' | 'urgent-review';
  reasons: ScoreReason[];
  normalizedText: string;
  phraseKeys: string[];
  domains: string[];
  createdAt: string;
  permalink?: string;
};

export type DashboardStats = {
  scannedToday: number;
  highRiskToday: number;
  mediumRiskToday: number;
  falsePositives: number;
  confirmedPatterns: number;
  topDomains: Array<{ domain: string; count: number }>;
  topPhrases: Array<{ phrase: string; count: number }>;
  recentDecisions: ScoreDecision[];
  config: ModMindConfig;
};

export const defaultConfig: ModMindConfig = {
  observeOnly: true,
  mediumThreshold: 35,
  highThreshold: 60,
  criticalThreshold: 82,
  repeatedPhraseWindow: 4,
  repeatedDomainWindow: 3,
  trustedDomains: ['reddit.com', 'redd.it', 'imgur.com', 'wikipedia.org'],
  watchedPhrases: ['free crypto', 'limited time', 'dm me', 'telegram', 'whatsapp'],
};
