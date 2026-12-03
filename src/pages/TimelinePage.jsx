import React, { useCallback, useEffect, useState } from 'react';
import { Clock, Cpu, FileClock } from 'lucide-react';
import { listInvestigations, listTimelineEvents } from '../services/triageService.js';
import { DataOriginBadge } from '../components/Badges.jsx';
import { EmptyState, ErrorState, LoadingState } from '../components/PageState.jsx';

export default function TimelinePage() {
  const [investigations, setInvestigations] = useState([]);
  const [events, setEvents] = useState([]);
  const [selectedInvId, setSelectedInvId] = useState('ALL');
  const [sourceFilter, setSourceFilter] = useState('ALL');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const loadData = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [invs, evs] = await Promise.all([listInvestigations(), listTimelineEvents()]);
      setInvestigations(invs);
      setEvents(evs);
    } catch (err) {
      setError(err.message || 'Failed to load investigation timeline.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const invMap = new Map(investigations.map((i) => [i.investigationId, i]));

  const visible = events.filter((ev) => {
    if (selectedInvId !== 'ALL' && ev.investigationId !== selectedInvId) return false;
    if (sourceFilter !== 'ALL' && ev.timestampSource !== sourceFilter) return false;
    return true;
  });

  return (
    <div className="space-y-6">
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-white">Investigation Timeline</h1>
          <p className="text-sm text-slate-400 mt-1">
            Chronological reconstruction distinguishing <strong className="text-amber-300">Original Evidence Timestamps</strong> (parsed from evidence files) from <strong className="text-blue-300">System Processing Timestamps</strong> (ingestion, extraction, review, reporting).
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <select
            value={selectedInvId}
            onChange={(e) => setSelectedInvId(e.target.value)}
            className="rounded-lg bg-slate-900 border border-slate-700 px-3 py-2 text-xs text-white"
          >
            <option value="ALL">All Investigations</option>
            {investigations.map((inv) => (
              <option key={inv.investigationId} value={inv.investigationId}>
                {inv.investigationId} — {inv.caseId}
              </option>
            ))}
          </select>

          <select
            value={sourceFilter}
            onChange={(e) => setSourceFilter(e.target.value)}
            className="rounded-lg bg-slate-900 border border-slate-700 px-3 py-2 text-xs text-white"
          >
            <option value="ALL">All Timestamp Sources</option>
            <option value="ORIGINAL_EVIDENCE">Original Evidence Only</option>
            <option value="SYSTEM_PROCESSING">System Processing Only</option>
          </select>
        </div>
      </div>

      {/* Legend */}
      <div className="flex flex-wrap gap-4 text-xs">
        <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-lg bg-amber-500/10 border border-amber-500/30 text-amber-200">
          <FileClock className="w-3.5 h-3.5 text-amber-400" />
          <span>ORIGINAL EVIDENCE TIMESTAMP (from file content)</span>
        </div>
        <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-lg bg-blue-500/10 border border-blue-500/30 text-blue-200">
          <Cpu className="w-3.5 h-3.5 text-blue-400" />
          <span>SYSTEM PROCESSING TIMESTAMP (triage action)</span>
        </div>
      </div>

      {error && <ErrorState message={error} onRetry={loadData} />}

      {loading ? (
        <LoadingState label="Reconstructing chronological timeline..." />
      ) : visible.length === 0 ? (
        <EmptyState
          title="No Timeline Events Recorded"
          description="Create an investigation, upload evidence, and run analysis to populate both original evidence and system processing events."
        />
      ) : (
        <div className="cyber-panel rounded-xl p-6">
          <div className="relative border-l-2 border-slate-800 pl-6 space-y-5">
            {visible.map((ev) => {
              const isOriginal = ev.timestampSource === 'ORIGINAL_EVIDENCE';
              const inv = invMap.get(ev.investigationId);
              return (
                <div key={ev.timelineId} className="relative">
                  <span
                    className={`absolute -left-[31px] top-1.5 w-3.5 h-3.5 rounded-full border-2 ${
                      isOriginal
                        ? 'bg-amber-400 border-amber-950'
                        : 'bg-blue-500 border-slate-950'
                    }`}
                  />
                  <div
                    className={`rounded-xl border p-4 ${
                      isOriginal
                        ? 'bg-amber-950/15 border-amber-500/30'
                        : 'bg-slate-900/70 border-slate-800'
                    }`}
                  >
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-2">
                        <span
                          className={`inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-semibold border ${
                            isOriginal
                              ? 'bg-amber-500/15 text-amber-300 border-amber-500/40'
                              : 'bg-blue-500/15 text-blue-300 border-blue-500/40'
                          }`}
                        >
                          <Clock className="w-3 h-3" />
                          {isOriginal ? 'ORIGINAL EVIDENCE' : 'SYSTEM PROCESSING'}
                        </span>
                        <span className="font-mono text-xs text-slate-400">
                          {inv ? inv.caseId : ev.investigationId}
                        </span>
                        {ev.evidenceId && (
                          <span className="font-mono text-xs text-slate-400">· {ev.evidenceId}</span>
                        )}
                        <DataOriginBadge isDemo={ev.isDemo} />
                      </div>
                      <span className="font-mono text-xs text-slate-300">
                        {new Date(ev.timestamp).toISOString()}
                      </span>
                    </div>
                    <h3 className="text-sm font-semibold text-white mt-2">{ev.title}</h3>
                    {ev.description && (
                      <p className="text-xs text-slate-400 mt-1 font-mono break-words">
                        {ev.description}
                      </p>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
