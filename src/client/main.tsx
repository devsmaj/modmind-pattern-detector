import React, { useEffect, useMemo, useState } from 'react';
import { createRoot } from 'react-dom/client';
import {
  Activity,
  AlertTriangle,
  CheckCircle2,
  Eye,
  Gauge,
  RefreshCw,
  RotateCcw,
  Settings,
  ShieldAlert,
  ShieldCheck,
  SlidersHorizontal,
} from 'lucide-react';
import type { DashboardStats, ModMindConfig, ScoreDecision } from '../shared/types';
import { defaultConfig } from '../shared/types';
import './styles.css';

type LoadState = 'loading' | 'ready' | 'error';

function App() {
  const [stats, setStats] = useState<DashboardStats | null>(null);
  const [loadState, setLoadState] = useState<LoadState>('loading');
  const [saving, setSaving] = useState(false);

  async function refresh() {
    setLoadState('loading');
    try {
      const response = await fetch('/api/dashboard');
      if (!response.ok) throw new Error(`Dashboard request failed: ${response.status}`);
      setStats((await response.json()) as DashboardStats);
      setLoadState('ready');
    } catch (error) {
      console.error(error);
      setLoadState('error');
    }
  }

  async function runSampleScan() {
    setSaving(true);
    try {
      await fetch('/api/sample-scan', { method: 'POST' });
      await refresh();
    } finally {
      setSaving(false);
    }
  }

  async function updateConfig(next: Partial<ModMindConfig>) {
    if (!stats) return;
    setSaving(true);
    try {
      const response = await fetch('/api/config', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(next),
      });
      const config = (await response.json()) as ModMindConfig;
      setStats({ ...stats, config });
    } finally {
      setSaving(false);
    }
  }

  async function resetConfig() {
    setSaving(true);
    try {
      await fetch('/api/config/reset', { method: 'POST' });
      await refresh();
    } finally {
      setSaving(false);
    }
  }

  useEffect(() => {
    void refresh();
  }, []);

  const activeStats = stats ?? emptyStats();

  return (
    <main className="appShell">
      <header className="topbar">
        <div>
          <p className="eyebrow">Moderator pattern intelligence</p>
          <h1>ModMind</h1>
        </div>
        <div className="toolbar">
          <button className="iconButton" type="button" onClick={refresh} aria-label="Refresh dashboard">
            <RefreshCw size={18} />
          </button>
          <button
            className="primaryButton"
            type="button"
            disabled={saving}
            onClick={runSampleScan}
          >
            <Activity size={17} />
            Test scan
          </button>
        </div>
      </header>

      {loadState === 'error' ? (
        <section className="notice errorNotice">
          <AlertTriangle size={20} />
          Dashboard data could not be loaded. Try refreshing after the Devvit server is ready.
        </section>
      ) : null}

      <section className="metricsGrid" aria-label="Today overview">
        <Metric icon={<Gauge />} label="Scanned today" value={activeStats.scannedToday} />
        <Metric icon={<ShieldAlert />} label="High risk" value={activeStats.highRiskToday} tone="danger" />
        <Metric icon={<Eye />} label="Medium risk" value={activeStats.mediumRiskToday} tone="warn" />
        <Metric icon={<CheckCircle2 />} label="Confirmed" value={activeStats.confirmedPatterns} tone="good" />
      </section>

      <section className="contentGrid">
        <section className="panel queuePanel">
          <div className="panelHeader">
            <div>
              <p className="eyebrow">Triage queue</p>
              <h2>Recent decisions</h2>
            </div>
            <span className={`modePill ${activeStats.config.observeOnly ? 'observe' : 'active'}`}>
              {activeStats.config.observeOnly ? 'Observe' : 'Active'}
            </span>
          </div>

          <div className="decisionList">
            {loadState === 'loading' ? <SkeletonRows /> : null}
            {loadState !== 'loading' && activeStats.recentDecisions.length === 0 ? (
              <div className="emptyState">
                <ShieldCheck size={28} />
                <p>No scans yet. Run a test scan or wait for new subreddit activity.</p>
              </div>
            ) : null}
            {activeStats.recentDecisions.map((decision) => (
              <DecisionRow key={`${decision.id}-${decision.createdAt}`} decision={decision} />
            ))}
          </div>
        </section>

        <aside className="sideStack">
          <SettingsPanel
            config={activeStats.config}
            saving={saving}
            onUpdate={updateConfig}
            onReset={resetConfig}
          />
          <PatternPanel
            title="Domains"
            items={activeStats.topDomains.map((item) => ({ label: item.domain, count: item.count }))}
          />
          <PatternPanel
            title="Phrases"
            items={activeStats.topPhrases.map((item) => ({ label: item.phrase, count: item.count }))}
          />
        </aside>
      </section>
    </main>
  );
}

function Metric({
  icon,
  label,
  value,
  tone = 'neutral',
}: {
  icon: React.ReactNode;
  label: string;
  value: number;
  tone?: 'neutral' | 'danger' | 'warn' | 'good';
}) {
  return (
    <article className={`metric ${tone}`}>
      <div className="metricIcon">{icon}</div>
      <div>
        <span>{label}</span>
        <strong>{value}</strong>
      </div>
    </article>
  );
}

function DecisionRow({ decision }: { decision: ScoreDecision }) {
  const reason = decision.reasons[0];

  return (
    <article className={`decision ${decision.level}`}>
      <div className="scoreDial" aria-label={`Risk score ${decision.score}`}>
        {decision.score}
      </div>
      <div className="decisionBody">
        <div className="decisionTopline">
          <strong>{decision.kind === 'post' ? 'Post' : 'Comment'}</strong>
          <span>{decision.author ?? 'unknown author'}</span>
          <span>{new Date(decision.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</span>
        </div>
        <p>{reason?.detail ?? 'No strong pattern signals found.'}</p>
        <div className="chips">
          <span>{decision.level}</span>
          <span>{decision.action}</span>
          {decision.domains.slice(0, 2).map((domain) => (
            <span key={domain}>{domain}</span>
          ))}
        </div>
      </div>
    </article>
  );
}

function SettingsPanel({
  config,
  saving,
  onUpdate,
  onReset,
}: {
  config: ModMindConfig;
  saving: boolean;
  onUpdate: (next: Partial<ModMindConfig>) => Promise<void>;
  onReset: () => Promise<void>;
}) {
  const watchedPhrases = useMemo(() => config.watchedPhrases.join(', '), [config.watchedPhrases]);

  return (
    <section className="panel">
      <div className="panelHeader compact">
        <div>
          <p className="eyebrow">Controls</p>
          <h2>Settings</h2>
        </div>
        <Settings size={20} />
      </div>

      <label className="toggleRow">
        <span>
          <strong>Observe mode</strong>
          <small>Scores without enforcement actions</small>
        </span>
        <input
          type="checkbox"
          checked={config.observeOnly}
          disabled={saving}
          onChange={(event) => void onUpdate({ observeOnly: event.currentTarget.checked })}
        />
      </label>

      <ThresholdSlider
        label="High risk"
        value={config.highThreshold}
        disabled={saving}
        onChange={(value) => onUpdate({ highThreshold: value })}
      />
      <ThresholdSlider
        label="Critical"
        value={config.criticalThreshold}
        disabled={saving}
        onChange={(value) => onUpdate({ criticalThreshold: value })}
      />

      <label className="textInput">
        <span>Watched phrases</span>
        <textarea
          value={watchedPhrases}
          disabled={saving}
          onChange={(event) =>
            void onUpdate({
              watchedPhrases: event.currentTarget.value
                .split(',')
                .map((item) => item.trim())
                .filter(Boolean),
            })
          }
        />
      </label>

      <button className="secondaryButton" type="button" disabled={saving} onClick={() => void onReset()}>
        <RotateCcw size={16} />
        Reset defaults
      </button>
    </section>
  );
}

function ThresholdSlider({
  label,
  value,
  disabled,
  onChange,
}: {
  label: string;
  value: number;
  disabled: boolean;
  onChange: (value: number) => Promise<void>;
}) {
  return (
    <label className="sliderRow">
      <span>
        <SlidersHorizontal size={16} />
        {label}
      </span>
      <input
        type="range"
        min="10"
        max="100"
        value={value}
        disabled={disabled}
        onChange={(event) => void onChange(Number(event.currentTarget.value))}
      />
      <strong>{value}</strong>
    </label>
  );
}

function PatternPanel({ title, items }: { title: string; items: Array<{ label: string; count: number }> }) {
  return (
    <section className="panel compactPanel">
      <div className="panelHeader compact">
        <h2>{title}</h2>
      </div>
      {items.length === 0 ? (
        <p className="muted">No repeated signals yet.</p>
      ) : (
        <div className="patternList">
          {items.map((item) => (
            <div key={item.label}>
              <span>{item.label}</span>
              <strong>{item.count}</strong>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}

function SkeletonRows() {
  return (
    <>
      <div className="skeleton" />
      <div className="skeleton" />
      <div className="skeleton" />
    </>
  );
}

function emptyStats(): DashboardStats {
  return {
    scannedToday: 0,
    highRiskToday: 0,
    mediumRiskToday: 0,
    falsePositives: 0,
    confirmedPatterns: 0,
    topDomains: [],
    topPhrases: [],
    recentDecisions: [],
    config: defaultConfig,
  };
}

createRoot(document.getElementById('root')!).render(<App />);
