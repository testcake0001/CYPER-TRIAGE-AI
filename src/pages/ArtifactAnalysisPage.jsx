import React, { useCallback, useEffect, useState } from 'react';
import { AlertTriangle, Cpu, Play } from 'lucide-react';
import {
  analyzeEvidenceById,
  listAnalysisRuns,
  listArtifacts,
  listEvidence,
  listInvestigations,
} from '../services/triageService.js';
import { DataOriginBadge } from '../components/Badges.jsx';
import { EmptyState, ErrorState, LoadingState } from '../components/PageState.jsx';

export default function ArtifactAnalysisPage() {
  const [evidence, setEvidence] = useState([]);
  const [investigations, setInvestigations] = useState([]);
  const [artifacts, setArtifacts] = useState([]);
  const [runs, setRuns] = useState([]);
  const [filterEvId, setFilterEvId] = useState('ALL');
  const [loading, setLoading] = useState(true);
  const [analyzingId, setAnalyzingId] = useState('');
  const [error, setError] = useState('');
  const [lastResult, setLastResult] = useState(null);

  const loadAll = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [evs, invs, arts, runRows] = await Promise.all([
        listEvidence(),
        listInvestigations(),
        listArtifacts(),
        listAnalysisRuns(),
      ]);
      setEvidence(evs);
      setInvestigations(invs);
      setArtifacts(arts);
      setRuns(runRows);
    } catch (err) {
      setError(err.message || 'Failed to load artifacts.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  const handleAnalyze = async (evidenceId) => {
    setAnalyzingId(evidenceId);
    setError('');
    setLastResult(null);
    try {
      const result = await analyzeEvidenceById(evidenceId, 'CyberTriage AI');
      setLastResult({ evidenceId, ...result });
      setFilterEvId(evidenceId);
      await loadAll();
    } catch (err) {
      setError(err.message || 'Artifact analysis failed.');
    } finally {
      setAnalyzingId('');
    }
  };

  const invMap = new Map(investigations.map((i) => [i.investigationId, i]));
  const latestRunByEv = new Map();
  for (const r of runs) {
    if (!latestRunByEv.has(r.evidenceId)) latestRunByEv.set(r.evidenceId, r);
  }

  const visibleArtifacts =
    filterEvId === 'ALL' ? artifacts : artifacts.filter((a) => a.evidenceId === filterEvId);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-white">Artifact Analysis</h1>
        <p className="text-sm text-slate-400 mt-1">
          Deterministic extraction for validated CSV rows, JSON event objects, and TXT log lines. Supports ISO 8601, epoch sec/ms, and YYYY-MM-DD HH:mm:ss timestamps.
        </p>
      </div>

      {error && <ErrorState message={error} onRetry={loadAll} />}

      {lastResult && (
        <div className="rounded-xl border border-blue-500/40 bg-blue-950/25 p-4 space-y-2">
          <div className="text-sm font-semibold text-blue-200">
            Analysis Completed ({lastResult.run.analysisRunId}) for {lastResult.evidenceId}
          </div>
          <div className="text-xs text-slate-300">
            Extracted <strong>{lastResult.artifacts.length}</strong> artifacts ·{' '}
            <strong>{lastResult.iocMatches.length}</strong> test IOC matches ·{' '}
            <strong>{lastResult.findings.length}</strong> findings ·{' '}
            <strong>{lastResult.warnings.length}</strong> warnings
          </div>
          {lastResult.warnings.length > 0 && (
            <div className="mt-2 rounded-lg bg-amber-950/30 border border-amber-500/30 p-3 space-y-1">
              <div className="flex items-center gap-1.5 text-xs font-semibold text-amber-300">
                <AlertTriangle className="w-3.5 h-3.5" />
                Parser & Metadata Warnings (handled gracefully)
              </div>
              {lastResult.warnings.map((w, idx) => (
                <div key={idx} className="text-xs text-amber-200/90 font-mono">
                  {w.line ? `Line ${w.line}: ` : ''}
                  {w.message}
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {loading ? (
        <LoadingState label="Loading evidence and extracted artifacts..." />
      ) : evidence.length === 0 ? (
        <EmptyState
          title="No Evidence Available to Analyze"
          description="Ingest .txt, .csv, or .json evidence in the Evidence Vault first."
        />
      ) : (
        <>
          {/* Evidence Analysis Runner Cards */}
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
            {evidence.map((ev) => {
              const latestRun = latestRunByEv.get(ev.evidenceId);
              const inv = invMap.get(ev.investigationId);
              const isRunning = analyzingId === ev.evidenceId;
              return (
                <div key={ev.evidenceId} className="cyber-panel rounded-xl p-4 flex flex-col justify-between gap-3">
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono text-xs text-blue-400">{ev.evidenceId}</span>
                      <DataOriginBadge isDemo={ev.isDemo} />
                    </div>
                    <h3 className="text-sm font-semibold text-white mt-1 truncate">{ev.filename}</h3>
                    <div className="text-xs text-slate-400 mt-0.5">
                      Case: {inv ? inv.caseId : ev.investigationId} · .{ev.extension}
                    </div>
                    {latestRun ? (
                      <div className="mt-2 text-[11px] text-emerald-300 bg-emerald-950/30 border border-emerald-500/30 rounded px-2 py-1">
                        Last run {latestRun.analysisRunId}: {latestRun.artifactCount} artifacts, {latestRun.iocMatchCount} IOC matches
                      </div>
                    ) : (
                      <div className="mt-2 text-[11px] text-slate-500">Not analyzed yet</div>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() => handleAnalyze(ev.evidenceId)}
                    disabled={Boolean(analyzingId)}
                    className="w-full inline-flex items-center justify-center gap-2 px-3 py-2 rounded-lg bg-blue-600 hover:bg-blue-500 text-white text-xs font-medium transition-colors disabled:opacity-50"
                  >
                    <Play className="w-3.5 h-3.5" />
                    {isRunning ? 'Analyzing...' : latestRun ? 'Re-Analyze Evidence' : 'Analyze'}
                  </button>
                </div>
              );
            })}
          </div>

          {/* Artifacts Table */}
          <div className="cyber-panel rounded-xl overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <Cpu className="w-4 h-4 text-blue-400" />
                <h2 className="text-sm font-semibold text-slate-200">
                  Extracted Artifacts ({visibleArtifacts.length})
                </h2>
              </div>
              <select
                value={filterEvId}
                onChange={(e) => setFilterEvId(e.target.value)}
                className="rounded-lg bg-slate-900 border border-slate-700 px-3 py-1.5 text-xs text-white"
              >
                <option value="ALL">All Evidence Files ({artifacts.length})</option>
                {evidence.map((ev) => (
                  <option key={ev.evidenceId} value={ev.evidenceId}>
                    {ev.evidenceId} — {ev.filename}
                  </option>
                ))}
              </select>
            </div>

            {visibleArtifacts.length === 0 ? (
              <div className="p-8 text-center text-sm text-slate-400">
                Click <strong>Analyze</strong> on an evidence file above to extract normalized artifacts.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-900/80 text-slate-400 uppercase tracking-wider">
                    <tr>
                      <th className="px-4 py-3">Artifact</th>
                      <th className="px-4 py-3">Source Ref</th>
                      <th className="px-4 py-3">Event Label</th>
                      <th className="px-4 py-3">Timestamp (Normalized / Raw)</th>
                      <th className="px-4 py-3">Extracted Indicators</th>
                      <th className="px-4 py-3">Excerpt</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800/80">
                    {visibleArtifacts.map((art) => (
                      <tr key={art.artifactId} className="hover:bg-slate-900/40 align-top">
                        <td className="px-4 py-3">
                          <div className="font-mono text-blue-400">{art.artifactId}</div>
                          <div className="text-[11px] text-slate-500">{art.evidenceId}</div>
                        </td>
                        <td className="px-4 py-3 font-mono text-slate-300 whitespace-nowrap">
                          <div>{art.sourceFilename}</div>
                          <div className="text-[11px] text-slate-500">{art.sourceRef}</div>
                        </td>
                        <td className="px-4 py-3">
                          <span className="inline-block px-2 py-0.5 rounded bg-slate-800 text-slate-200 font-mono text-[11px]">
                            {art.eventLabel}
                          </span>
                          {!art.metadataComplete && (
                            <div className="text-[10px] text-amber-400 mt-1">
                              Incomplete metadata
                            </div>
                          )}
                        </td>
                        <td className="px-4 py-3 font-mono text-[11px]">
                          {art.parsedTimestamp ? (
                            <div className="text-emerald-300">{art.parsedTimestamp}</div>
                          ) : (
                            <div className="text-slate-500">No valid timestamp</div>
                          )}
                          {art.originalTimestamp && (
                            <div className="text-slate-500">raw: {art.originalTimestamp}</div>
                          )}
                        </td>
                        <td className="px-4 py-3 font-mono text-[11px] space-y-1">
                          {art.ips?.length > 0 && (
                            <div className="text-cyan-300">IP: {art.ips.join(', ')}</div>
                          )}
                          {art.domains?.length > 0 && (
                            <div className="text-violet-300">DOM: {art.domains.join(', ')}</div>
                          )}
                          {art.hashes?.length > 0 && (
                            <div className="text-amber-300 break-all">
                              HASH: {art.hashes.map((h) => `${h.slice(0, 12)}...`).join(', ')}
                            </div>
                          )}
                          {!art.ips?.length && !art.domains?.length && !art.hashes?.length && (
                            <span className="text-slate-600">—</span>
                          )}
                        </td>
                        <td className="px-4 py-3 font-mono text-[11px] text-slate-400 max-w-xs break-words">
                          {art.rawExcerpt}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </>
      )}
    </div>
  );
}
