import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  AlertOctagon,
  ArrowRight,
  Cpu,
  Database,
  FolderKanban,
  HardDrive,
  ShieldAlert,
  Sparkles,
  Trash2,
} from 'lucide-react';
import {
  getOverviewStats,
  loadFullDemoWorkflow,
  removeDemoInvestigations,
} from '../services/triageService.js';
import { getSettings } from '../services/settingsService.js';
import { DataOriginBadge, StatusBadge } from '../components/Badges.jsx';
import { EmptyState, ErrorState, LoadingState } from '../components/PageState.jsx';

const PRIORITY_COLORS = {
  CRITICAL: '#f43f5e',
  HIGH: '#f59e0b',
  MEDIUM: '#0ea5e9',
  LOW: '#64748b',
};

export default function OverviewPage() {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [demoLoading, setDemoLoading] = useState(false);
  const [banner, setBanner] = useState('');

  const loadData = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await getOverviewStats();
      setData(res);
    } catch (err) {
      setError(err.message || 'Failed to load overview metrics.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleLoadDemo = async () => {
    setDemoLoading(true);
    setError('');
    setBanner('');
    try {
      const res = await loadFullDemoWorkflow();
      setBanner(
        `Loaded synthetic demo investigation ${res.investigation.caseId} (${res.uploadedCount} new sample file(s) ingested & analyzed).`
      );
      await loadData();
    } catch (err) {
      setError(err.message || 'Failed to load demo investigation.');
    } finally {
      setDemoLoading(false);
    }
  };

  const handleRemoveDemo = async () => {
    setDemoLoading(true);
    setError('');
    setBanner('');
    try {
      const res = await removeDemoInvestigations(getSettings().defaultInvestigator);
      setBanner(
        res.removedCount > 0
          ? `Removed ${res.removedCount} synthetic demo investigation(s) and associated demo records.`
          : 'No demo investigation was present.'
      );
      await loadData();
    } catch (err) {
      setError(err.message || 'Failed to remove demo investigation.');
    } finally {
      setDemoLoading(false);
    }
  };

  const charts = useMemo(() => {
    if (!data) return { risk: [], categories: [], activity: [], evidence: [] };

    const riskCounts = { CRITICAL: 0, HIGH: 0, MEDIUM: 0, LOW: 0 };
    for (const f of data.findings) {
      if (riskCounts[f.priority] !== undefined) riskCounts[f.priority] += 1;
    }
    const risk = Object.entries(riskCounts).map(([name, value]) => ({ name, value }));

    const catMap = new Map();
    for (const f of data.findings) {
      const cat = f.category || 'Uncategorized';
      catMap.set(cat, (catMap.get(cat) || 0) + 1);
    }
    const categories = Array.from(catMap.entries()).map(([name, count]) => ({
      name: name.length > 18 ? `${name.slice(0, 16)}..` : name,
      count,
    }));

    const actMap = new Map();
    for (const log of data.auditLogs) {
      const label = log.action.replace(/_/g, ' ');
      actMap.set(label, (actMap.get(label) || 0) + 1);
    }
    const activity = Array.from(actMap.entries())
      .slice(0, 6)
      .map(([action, count]) => ({
        action: action.length > 16 ? `${action.slice(0, 14)}..` : action,
        count,
      }));

    const artPerEv = new Map();
    for (const a of data.artifacts) {
      artPerEv.set(a.evidenceId, (artPerEv.get(a.evidenceId) || 0) + 1);
    }
    const evidence = data.evidence.slice(0, 6).map((ev) => ({
      name: ev.filename.length > 14 ? `${ev.filename.slice(0, 12)}..` : ev.filename,
      artifacts: artPerEv.get(ev.evidenceId) || 0,
    }));

    return { risk, categories, activity, evidence };
  }, [data]);

  const demoCount = useMemo(
    () => (data?.investigations || []).filter((i) => i.isDemo).length,
    [data]
  );

  const invMap = useMemo(() => {
    const m = new Map();
    for (const inv of data?.investigations || []) m.set(inv.investigationId, inv);
    return m;
  }, [data]);

  if (loading) return <LoadingState label="Computing telemetry from IndexedDB..." />;
  if (error && !data) return <ErrorState message={error} onRetry={loadData} />;

  const statCards = [
    {
      label: 'Total Investigations',
      value: data.stats.totalInvestigations,
      icon: FolderKanban,
      accent: 'text-blue-400',
    },
    {
      label: 'Evidence Files',
      value: data.stats.evidenceFiles,
      icon: HardDrive,
      accent: 'text-cyan-400',
    },
    {
      label: 'Total Artifacts',
      value: data.stats.totalArtifacts,
      icon: Cpu,
      accent: 'text-indigo-400',
    },
    {
      label: 'IOC Matches',
      value: data.stats.iocMatches,
      icon: ShieldAlert,
      accent: 'text-violet-400',
    },
    {
      label: 'Critical Findings',
      value: data.stats.criticalFindings,
      icon: AlertOctagon,
      accent: 'text-rose-400',
    },
    {
      label: 'Pending Reviews',
      value: data.stats.pendingReviews,
      icon: Database,
      accent: 'text-amber-400',
    },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 border-b border-slate-800/80 pb-5">
        <div>
          <div className="flex items-center gap-2.5">
            <span className="font-mono text-xs text-cyan-400 uppercase tracking-widest">
              // SOC TRIAGE TELEMETRY
            </span>
            {demoCount > 0 && <DataOriginBadge isDemo />}
          </div>
          <h1 className="text-2xl font-bold tracking-tight text-white mt-1">
            Command Overview
          </h1>
          <p className="text-xs font-mono text-slate-400 mt-1">
            Live metrics computed from local IndexedDB vault. Zero synthetic placeholders.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {demoCount > 0 && (
            <button
              type="button"
              onClick={handleRemoveDemo}
              disabled={demoLoading}
              className="inline-flex items-center gap-2 px-3.5 py-2 rounded-md bg-rose-600/15 hover:bg-rose-600/30 border border-rose-500/45 text-rose-200 text-xs font-mono uppercase tracking-wider transition-colors disabled:opacity-50"
            >
              <Trash2 className="w-3.5 h-3.5" />
              Remove Demo Investigation
            </button>
          )}
          <button
            type="button"
            onClick={handleLoadDemo}
            disabled={demoLoading}
            className="inline-flex items-center gap-2 px-3.5 py-2 rounded-md bg-purple-600/15 hover:bg-purple-600/30 border border-purple-500/45 text-purple-200 text-xs font-mono uppercase tracking-wider transition-colors disabled:opacity-50"
          >
            <Sparkles className="w-3.5 h-3.5" />
            {demoLoading ? 'Loading Demo...' : 'Load Demo Investigation'}
          </button>
          <Link
            to="/investigations"
            className="inline-flex items-center gap-2 px-4 py-2 rounded-md bg-cyan-600 hover:bg-cyan-500 text-slate-950 font-semibold text-xs font-mono uppercase tracking-wider transition-colors"
          >
            New Investigation
            <ArrowRight className="w-3.5 h-3.5" />
          </Link>
        </div>
      </div>

      {error && <ErrorState message={error} onRetry={loadData} />}
      {banner && (
        <div className="rounded-md border border-emerald-500/45 bg-emerald-950/25 px-4 py-3 text-xs font-mono text-emerald-200">
          {banner}
        </div>
      )}

      {/* Stat Cards */}
      <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-6 gap-3.5">
        {statCards.map((card) => {
          const Icon = card.icon;
          return (
            <div key={card.label} className="cyber-panel cyber-panel-interactive rounded-lg p-4">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[10px] text-slate-400 font-mono uppercase tracking-wider">
                  {card.label}
                </span>
                <Icon className={`w-4 h-4 shrink-0 ${card.accent}`} />
              </div>
              <div className="text-2xl font-bold text-white mt-2.5 font-mono tracking-tight">
                {card.value}
              </div>
            </div>
          );
        })}
      </div>

      {data.stats.totalInvestigations === 0 ? (
        <EmptyState
          title="No Investigations Yet"
          description="Create your first forensic triage investigation or click 'Load Demo Investigation' above to run CASE-2026-001 with synthetic CSV, JSON, and TXT evidence."
          action={
            <button
              type="button"
              onClick={handleLoadDemo}
              disabled={demoLoading}
              className="px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-500 text-white text-sm font-medium"
            >
              Load CASE-2026-001 Demo
            </button>
          }
        />
      ) : (
        <>
          {/* Charts Grid */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="cyber-panel rounded-xl p-5">
              <h2 className="text-sm font-semibold text-slate-200 mb-4">Risk Distribution</h2>
              {data.findings.length === 0 ? (
                <p className="text-xs text-slate-500 py-14 text-center">
                  Analyze evidence files to populate risk score distribution.
                </p>
              ) : (
                <div className="h-56">
                  <ResponsiveContainer width="100%" height="100%">
                    <PieChart>
                      <Pie
                        data={charts.risk}
                        dataKey="value"
                        nameKey="name"
                        cx="50%"
                        cy="50%"
                        innerRadius={48}
                        outerRadius={80}
                        paddingAngle={3}
                      >
                        {charts.risk.map((entry) => (
                          <Cell key={entry.name} fill={PRIORITY_COLORS[entry.name]} />
                        ))}
                      </Pie>
                      <Tooltip
                        contentStyle={{
                          backgroundColor: '#0b1222',
                          borderColor: '#1e3a8a',
                          color: '#e2e8f0',
                          fontSize: '12px',
                        }}
                      />
                    </PieChart>
                  </ResponsiveContainer>
                </div>
              )}
              <div className="flex flex-wrap justify-center gap-4 mt-2 text-xs text-slate-400">
                {charts.risk.map((r) => (
                  <div key={r.name} className="flex items-center gap-1.5">
                    <span
                      className="w-2.5 h-2.5 rounded-full"
                      style={{ backgroundColor: PRIORITY_COLORS[r.name] }}
                    />
                    <span>
                      {r.name}: <strong className="text-slate-200">{r.value}</strong>
                    </span>
                  </div>
                ))}
              </div>
            </div>

            <div className="cyber-panel rounded-xl p-5">
              <h2 className="text-sm font-semibold text-slate-200 mb-4">Findings by Category</h2>
              {charts.categories.length === 0 ? (
                <p className="text-xs text-slate-500 py-14 text-center">
                  No scored findings yet.
                </p>
              ) : (
                <div className="h-60">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={charts.categories}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
                      <XAxis dataKey="name" stroke="#94a3b8" fontSize={11} />
                      <YAxis stroke="#94a3b8" fontSize={11} allowDecimals={false} />
                      <Tooltip
                        contentStyle={{
                          backgroundColor: '#0b1222',
                          borderColor: '#1e3a8a',
                          color: '#e2e8f0',
                          fontSize: '12px',
                        }}
                      />
                      <Bar dataKey="count" fill="#3b82f6" radius={[4, 4, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              )}
            </div>

            <div className="cyber-panel rounded-xl p-5">
              <h2 className="text-sm font-semibold text-slate-200 mb-4">Investigation Activity (Audit Events)</h2>
              {charts.activity.length === 0 ? (
                <p className="text-xs text-slate-500 py-14 text-center">No audit events recorded.</p>
              ) : (
                <div className="h-60">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={charts.activity}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
                      <XAxis dataKey="action" stroke="#94a3b8" fontSize={10} />
                      <YAxis stroke="#94a3b8" fontSize={11} allowDecimals={false} />
                      <Tooltip
                        contentStyle={{
                          backgroundColor: '#0b1222',
                          borderColor: '#1e3a8a',
                          color: '#e2e8f0',
                          fontSize: '12px',
                        }}
                      />
                      <Bar dataKey="count" fill="#0ea5e9" radius={[4, 4, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              )}
            </div>

            <div className="cyber-panel rounded-xl p-5">
              <h2 className="text-sm font-semibold text-slate-200 mb-4">Evidence Processing (Artifacts per File)</h2>
              {charts.evidence.length === 0 ? (
                <p className="text-xs text-slate-500 py-14 text-center">
                  Upload and analyze evidence to view extraction metrics.
                </p>
              ) : (
                <div className="h-60">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={charts.evidence}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
                      <XAxis dataKey="name" stroke="#94a3b8" fontSize={11} />
                      <YAxis stroke="#94a3b8" fontSize={11} allowDecimals={false} />
                      <Tooltip
                        contentStyle={{
                          backgroundColor: '#0b1222',
                          borderColor: '#1e3a8a',
                          color: '#e2e8f0',
                          fontSize: '12px',
                        }}
                      />
                      <Bar dataKey="artifacts" fill="#6366f1" radius={[4, 4, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              )}
            </div>
          </div>

          {/* Recent Activity Feed */}
          <div className="cyber-panel rounded-xl p-5">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-sm font-semibold text-slate-200">Recent Audit Activity Feed</h2>
              <Link to="/investigations" className="text-xs text-blue-400 hover:text-blue-300">
                View case logs →
              </Link>
            </div>
            {data.auditLogs.length === 0 ? (
              <p className="text-sm text-slate-500">No activity yet.</p>
            ) : (
              <div className="divide-y divide-slate-800/80">
                {data.auditLogs.slice(0, 8).map((log) => {
                  const inv = log.investigationId ? invMap.get(log.investigationId) : null;
                  return (
                    <div
                      key={log.eventId}
                      className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-sm"
                    >
                      <div className="space-y-0.5">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-mono text-xs text-blue-400">{log.eventId}</span>
                          <span className="font-medium text-slate-200">{log.action}</span>
                          {inv && <DataOriginBadge isDemo={inv.isDemo} />}
                          <StatusBadge status={log.result.startsWith('SUCCESS') || log.result === 'PASS' ? 'PASS' : log.result === 'FAILED' || log.result === 'FAIL' ? 'FAIL' : log.result} />
                        </div>
                        <p className="text-xs text-slate-400">{log.details}</p>
                      </div>
                      <div className="text-xs text-slate-500 font-mono shrink-0">
                        {log.actor} · {new Date(log.timestamp).toLocaleString()}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </>
      )}
    </div>
  );
}
