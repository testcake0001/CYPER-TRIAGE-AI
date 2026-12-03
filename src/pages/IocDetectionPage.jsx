import React, { useCallback, useEffect, useState } from 'react';
import { ShieldAlert, ShieldCheck } from 'lucide-react';
import {
  getSyntheticIocCatalog,
  listInvestigations,
  listIocMatches,
} from '../services/triageService.js';
import { DataOriginBadge, StatusBadge } from '../components/Badges.jsx';
import { EmptyState, ErrorState, LoadingState } from '../components/PageState.jsx';

export default function IocDetectionPage() {
  const [matches, setMatches] = useState([]);
  const [investigations, setInvestigations] = useState([]);
  const [selectedInvId, setSelectedInvId] = useState('ALL');
  const [tab, setTab] = useState('matches');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const catalog = getSyntheticIocCatalog();

  const loadData = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [m, invs] = await Promise.all([listIocMatches(), listInvestigations()]);
      setMatches(m);
      setInvestigations(invs);
    } catch (err) {
      setError(err.message || 'Failed to load IOC detection results.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const invMap = new Map(investigations.map((i) => [i.investigationId, i]));
  const visibleMatches =
    selectedInvId === 'ALL' ? matches : matches.filter((m) => m.investigationId === selectedInvId);

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-white">IOC Detection</h1>
          <p className="text-sm text-slate-400 mt-1">
            Matches extracted artifacts against local synthetic IOC definitions only (RFC 5737 documentation IPs, .test/.example domains, synthetic labels, and test SHA-256). No external lookups.
          </p>
        </div>

        <div className="flex gap-2">
          <button
            type="button"
            onClick={() => setTab('matches')}
            className={`px-3 py-2 rounded-lg text-xs font-medium border transition-colors ${
              tab === 'matches'
                ? 'bg-blue-600/25 border-blue-500/50 text-blue-200'
                : 'bg-slate-900 border-slate-700 text-slate-400 hover:text-white'
            }`}
          >
            Detected Matches ({matches.length})
          </button>
          <button
            type="button"
            onClick={() => setTab('catalog')}
            className={`px-3 py-2 rounded-lg text-xs font-medium border transition-colors ${
              tab === 'catalog'
                ? 'bg-blue-600/25 border-blue-500/50 text-blue-200'
                : 'bg-slate-900 border-slate-700 text-slate-400 hover:text-white'
            }`}
          >
            Synthetic IOC List ({catalog.length})
          </button>
        </div>
      </div>

      {error && <ErrorState message={error} onRetry={loadData} />}

      {tab === 'matches' ? (
        loading ? (
          <LoadingState label="Loading IOC detection matches..." />
        ) : visibleMatches.length === 0 ? (
          <EmptyState
            title="No Test IOC Matches Detected Yet"
            description="Run Artifact Analysis on uploaded evidence files to match hashes, documentation IPs, example domains, and synthetic labels."
          />
        ) : (
          <div className="cyber-panel rounded-xl overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-center gap-2 text-sm font-semibold text-slate-200">
                <ShieldAlert className="w-4 h-4 text-violet-400" />
                <span>Matched Indicators ({visibleMatches.length})</span>
              </div>
              <select
                value={selectedInvId}
                onChange={(e) => setSelectedInvId(e.target.value)}
                className="rounded-lg bg-slate-900 border border-slate-700 px-3 py-1.5 text-xs text-white"
              >
                <option value="ALL">All Investigations ({matches.length})</option>
                {investigations.map((inv) => (
                  <option key={inv.investigationId} value={inv.investigationId}>
                    {inv.investigationId} — {inv.caseId}
                  </option>
                ))}
              </select>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-900/80 text-slate-400 uppercase tracking-wider">
                  <tr>
                    <th className="px-4 py-3">Matched Indicator</th>
                    <th className="px-4 py-3">Type</th>
                    <th className="px-4 py-3">Source Evidence</th>
                    <th className="px-4 py-3">Matching Rule</th>
                    <th className="px-4 py-3">Detected At</th>
                    <th className="px-4 py-3">Validation Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/80">
                  {visibleMatches.map((m) => {
                    const inv = invMap.get(m.investigationId);
                    return (
                      <tr key={m.matchId} className="hover:bg-slate-900/40 align-top">
                        <td className="px-4 py-3">
                          <div className="font-mono text-white font-semibold break-all">
                            {m.indicatorValue}
                          </div>
                          <div className="text-[11px] text-slate-400 mt-0.5">{m.iocId}</div>
                        </td>
                        <td className="px-4 py-3 font-mono text-cyan-300 uppercase">
                          {m.indicatorType}
                        </td>
                        <td className="px-4 py-3">
                          <div className="text-slate-200 font-medium">
                            {m.evidenceId} · {m.sourceFilename}
                          </div>
                          <div className="text-[11px] font-mono text-slate-400">
                            {m.sourceRef} {inv ? `(${inv.caseId})` : ''}
                          </div>
                          <div className="mt-1">
                            <DataOriginBadge isDemo={m.isDemo} />
                          </div>
                        </td>
                        <td className="px-4 py-3 text-slate-300">{m.matchingRule}</td>
                        <td className="px-4 py-3 font-mono text-[11px] text-slate-400 whitespace-nowrap">
                          {new Date(m.detectedAt).toLocaleString()}
                        </td>
                        <td className="px-4 py-3">
                          <StatusBadge status={m.validationStatus} />
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        )
      ) : (
        <div className="cyber-panel rounded-xl overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-800 flex items-center gap-2 text-sm font-semibold text-slate-200">
            <ShieldCheck className="w-4 h-4 text-emerald-400" />
            <span>Local Synthetic IOC Ruleset (src/data/iocs.json)</span>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-900/80 text-slate-400 uppercase tracking-wider">
                <tr>
                  <th className="px-4 py-3">IOC ID</th>
                  <th className="px-4 py-3">Value</th>
                  <th className="px-4 py-3">Type</th>
                  <th className="px-4 py-3">Source</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3">Description</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/80">
                {catalog.map((item) => (
                  <tr key={item.id} className="hover:bg-slate-900/40 align-top">
                    <td className="px-4 py-3 font-mono text-blue-400">{item.id}</td>
                    <td className="px-4 py-3 font-mono text-white break-all max-w-[220px]">
                      {item.value}
                    </td>
                    <td className="px-4 py-3 font-mono text-cyan-300 uppercase">{item.type}</td>
                    <td className="px-4 py-3 text-slate-300">{item.source}</td>
                    <td className="px-4 py-3">
                      <StatusBadge status={item.status} />
                    </td>
                    <td className="px-4 py-3 text-slate-400 max-w-md">{item.description}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
