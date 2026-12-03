import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertOctagon,
  ArrowUpDown,
  Brain,
  Search,
  Sparkles,
  X,
} from 'lucide-react';
import {
  listFindings,
  listInvestigations,
  updateFindingReview,
} from '../services/triageService.js';
import { generateFindingAiExplanation } from '../services/aiService.js';
import { getSettings } from '../services/settingsService.js';
import { DataOriginBadge, PriorityBadge, StatusBadge } from '../components/Badges.jsx';
import { EmptyState, ErrorState, LoadingState } from '../components/PageState.jsx';

export default function FindingsPage() {
  const [findings, setFindings] = useState([]);
  const [investigations, setInvestigations] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  // Filters
  const [searchQuery, setSearchQuery] = useState('');
  const [priorityFilter, setPriorityFilter] = useState('ALL');
  const [categoryFilter, setCategoryFilter] = useState('ALL');
  const [sortDir, setSortDir] = useState('desc');

  // Drawer state
  const [selectedId, setSelectedId] = useState('');
  const [draftStatus, setDraftStatus] = useState('Pending Review');
  const [draftNotes, setDraftNotes] = useState('');
  const [saving, setSaving] = useState(false);
  const [aiLoading, setAiLoading] = useState(false);
  const [aiError, setAiError] = useState('');

  const loadData = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [fnds, invs] = await Promise.all([listFindings(), listInvestigations()]);
      setFindings(fnds);
      setInvestigations(invs);
    } catch (err) {
      setError(err.message || 'Failed to load findings.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const categories = useMemo(
    () => Array.from(new Set(findings.map((f) => f.category).filter(Boolean))),
    [findings]
  );

  const filtered = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return findings
      .filter((f) => {
        if (priorityFilter !== 'ALL' && f.priority !== priorityFilter) return false;
        if (categoryFilter !== 'ALL' && f.category !== categoryFilter) return false;
        if (q) {
          const hay = `${f.findingId} ${f.title} ${f.detectionReason} ${f.sourceFilename} ${f.category}`.toLowerCase();
          if (!hay.includes(q)) return false;
        }
        return true;
      })
      .sort((a, b) => (sortDir === 'desc' ? b.score - a.score : a.score - b.score));
  }, [findings, priorityFilter, categoryFilter, searchQuery, sortDir]);

  const selectedFinding = useMemo(
    () => findings.find((f) => f.findingId === selectedId) || null,
    [findings, selectedId]
  );

  useEffect(() => {
    if (selectedFinding) {
      setDraftStatus(selectedFinding.status);
      setDraftNotes(selectedFinding.notes || '');
      setAiError('');
    }
  }, [selectedFinding]);

  const handleSaveReview = async () => {
    if (!selectedFinding) return;
    setSaving(true);
    setError('');
    try {
      await updateFindingReview({
        findingId: selectedFinding.findingId,
        status: draftStatus,
        notes: draftNotes,
        actor: getSettings().defaultInvestigator,
      });
      await loadData();
    } catch (err) {
      setError(err.message || 'Failed to save finding review.');
    } finally {
      setSaving(false);
    }
  };

  const handleGenerateAi = async () => {
    if (!selectedFinding) return;
    setAiLoading(true);
    setAiError('');
    try {
      const inv = investigations.find((i) => i.investigationId === selectedFinding.investigationId);
      const aiExplanation = await generateFindingAiExplanation({
        finding: selectedFinding,
        investigationId: selectedFinding.investigationId,
        investigatorName: inv?.investigatorName || getSettings().defaultInvestigator,
      });
      await updateFindingReview({
        findingId: selectedFinding.findingId,
        aiExplanation,
        actor: getSettings().defaultInvestigator,
      });
      await loadData();
    } catch (err) {
      setAiError(err.message || 'AI explanation failed.');
    } finally {
      setAiLoading(false);
    }
  };

  const invMap = new Map(investigations.map((i) => [i.investigationId, i]));

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-white">Findings & Explainable Risk Scoring</h1>
        <p className="text-sm text-slate-400 mt-1">
          Deterministic heuristic scoring (exact IOC +40, ≥3 related suspicious events +20, unusual label +15, incomplete metadata +5; max 100). Every finding links directly to supporting evidence.
        </p>
      </div>

      {error && <ErrorState message={error} onRetry={loadData} />}

      {/* Filter Toolbar */}
      <div className="cyber-panel rounded-xl p-4 flex flex-col md:flex-row gap-3 items-stretch md:items-center">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
          <input
            type="text"
            placeholder="Search findings, indicators, reasons, filenames..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full rounded-lg bg-slate-900 border border-slate-700 pl-9 pr-3 py-2 text-xs text-white focus:outline-none focus:border-blue-500"
          />
        </div>

        <select
          value={priorityFilter}
          onChange={(e) => setPriorityFilter(e.target.value)}
          className="rounded-lg bg-slate-900 border border-slate-700 px-3 py-2 text-xs text-white"
        >
          <option value="ALL">All Priorities</option>
          <option value="CRITICAL">CRITICAL (75–100)</option>
          <option value="HIGH">HIGH (50–74)</option>
          <option value="MEDIUM">MEDIUM (25–49)</option>
          <option value="LOW">LOW (0–24)</option>
        </select>

        <select
          value={categoryFilter}
          onChange={(e) => setCategoryFilter(e.target.value)}
          className="rounded-lg bg-slate-900 border border-slate-700 px-3 py-2 text-xs text-white"
        >
          <option value="ALL">All Categories</option>
          {categories.map((cat) => (
            <option key={cat} value={cat}>
              {cat}
            </option>
          ))}
        </select>

        <button
          type="button"
          onClick={() => setSortDir((d) => (d === 'desc' ? 'asc' : 'desc'))}
          className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-xs text-slate-200"
        >
          <ArrowUpDown className="w-3.5 h-3.5" />
          Score ({sortDir === 'desc' ? 'High → Low' : 'Low → High'})
        </button>
      </div>

      {loading ? (
        <LoadingState label="Loading scored findings..." />
      ) : filtered.length === 0 ? (
        <EmptyState
          title="No Findings Match Filter"
          description={
            findings.length === 0
              ? 'Analyze uploaded evidence files in Artifact Analysis to score findings.'
              : 'Adjust your search query or priority/category filters.'
          }
        />
      ) : (
        <div className="cyber-panel rounded-xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-900/80 text-slate-400 uppercase tracking-wider">
                <tr>
                  <th className="px-4 py-3">Finding</th>
                  <th className="px-4 py-3">Score</th>
                  <th className="px-4 py-3">Priority</th>
                  <th className="px-4 py-3">Category</th>
                  <th className="px-4 py-3">Evidence Reference</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3 text-right">Inspect</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/80">
                {filtered.map((f) => {
                  const inv = invMap.get(f.investigationId);
                  return (
                    <tr
                      key={f.findingId}
                      onClick={() => setSelectedId(f.findingId)}
                      className={`cursor-pointer transition-colors ${
                        selectedId === f.findingId ? 'bg-blue-950/35' : 'hover:bg-slate-900/40'
                      }`}
                    >
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-2">
                          <span className="font-mono text-blue-400">{f.findingId}</span>
                          {f.repeatCount > 1 && (
                            <span className="px-1.5 py-0.5 rounded bg-slate-800 text-slate-300 font-mono text-[10px]">
                              Repeat x{f.repeatCount}
                            </span>
                          )}
                          <DataOriginBadge isDemo={f.isDemo} />
                        </div>
                        <div className="font-semibold text-white mt-1">{f.title}</div>
                        <div className="text-[11px] text-slate-400 mt-0.5 line-clamp-1">
                          {f.detectionReason}
                        </div>
                      </td>
                      <td className="px-4 py-3 font-mono text-base font-bold text-white">
                        {f.score}
                      </td>
                      <td className="px-4 py-3">
                        <PriorityBadge priority={f.priority} />
                      </td>
                      <td className="px-4 py-3 text-slate-300">{f.category}</td>
                      <td className="px-4 py-3">
                        <div className="font-mono text-slate-200">{f.evidenceId}</div>
                        <div className="text-[11px] text-slate-400">
                          {f.sourceFilename} {inv ? `(${inv.caseId})` : ''}
                        </div>
                      </td>
                      <td className="px-4 py-3">
                        <StatusBadge status={f.status} />
                      </td>
                      <td className="px-4 py-3 text-right">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setSelectedId(f.findingId);
                          }}
                          className="px-2.5 py-1 rounded bg-blue-600/20 hover:bg-blue-600/35 text-blue-300 border border-blue-500/40"
                        >
                          Details
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Detail Drawer */}
      {selectedFinding && (
        <div className="fixed inset-0 z-50 flex justify-end">
          <div
            className="fixed inset-0 bg-black/65"
            onClick={() => setSelectedId('')}
          />
          <div className="relative z-10 w-full max-w-2xl bg-[#080f20] border-l border-slate-800 h-full overflow-y-auto p-6 space-y-6 shadow-2xl">
            <div className="flex items-start justify-between gap-4 border-b border-slate-800 pb-4">
              <div>
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="font-mono text-xs text-blue-400">{selectedFinding.findingId}</span>
                  <PriorityBadge priority={selectedFinding.priority} />
                  <StatusBadge status={selectedFinding.status} />
                  <DataOriginBadge isDemo={selectedFinding.isDemo} />
                </div>
                <h2 className="text-lg font-bold text-white mt-1.5">{selectedFinding.title}</h2>
                <p className="text-xs text-slate-400 mt-1">
                  Evidence: <span className="font-mono text-slate-200">{selectedFinding.evidenceId}</span> ({selectedFinding.sourceFilename}) · Deduplicated Repeat Count:{' '}
                  <strong className="text-white">{selectedFinding.repeatCount || 1}</strong>
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedId('')}
                className="p-1.5 rounded-lg bg-slate-900 border border-slate-700 text-slate-400 hover:text-white"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Explainable Score Breakdown */}
            <div className="cyber-panel rounded-xl p-4 space-y-3">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2 text-sm font-semibold text-slate-200">
                  <AlertOctagon className="w-4 h-4 text-blue-400" />
                  <span>Deterministic Risk Score Breakdown</span>
                </div>
                <span className="font-mono text-xl font-bold text-white">
                  {selectedFinding.score} / 100
                </span>
              </div>
              <div className="space-y-2">
                {(selectedFinding.triggeredRules || []).map((rule, idx) => (
                  <div
                    key={idx}
                    className="rounded-lg bg-slate-900/80 border border-slate-800 p-3 flex items-start justify-between gap-3 text-xs"
                  >
                    <div>
                      <div className="font-semibold text-slate-200">{rule.name}</div>
                      <div className="text-slate-400 mt-0.5">{rule.detail}</div>
                    </div>
                    <span className="font-mono font-bold text-blue-400 shrink-0">
                      +{rule.contribution}
                    </span>
                  </div>
                ))}
              </div>
              <div className="text-xs text-slate-300 pt-1">
                <strong>Detection Reason:</strong> {selectedFinding.detectionReason}
              </div>
              <div className="text-xs text-emerald-300 bg-emerald-950/25 border border-emerald-500/30 rounded-lg p-3">
                <strong>Recommended Review Action:</strong> {selectedFinding.recommendedAction}
              </div>
            </div>

            {/* Supporting Evidence Excerpts */}
            <div className="cyber-panel rounded-xl p-4 space-y-2.5">
              <h3 className="text-sm font-semibold text-slate-200">Supporting Evidence References</h3>
              <div className="space-y-2 max-h-56 overflow-y-auto">
                {(selectedFinding.supportingEvidence || []).map((evRef, idx) => (
                  <div
                    key={idx}
                    className="rounded-lg bg-slate-950/70 border border-slate-800 p-2.5 text-xs space-y-1"
                  >
                    <div className="flex justify-between font-mono text-[11px] text-blue-400">
                      <span>{evRef.sourceRef}</span>
                      <span className="text-slate-400">{evRef.timestamp || 'No original timestamp'}</span>
                    </div>
                    <div className="font-mono text-[11px] text-slate-300 break-words">
                      {evRef.excerpt}
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* Optional Advisory AI Explanation */}
            <div className="cyber-panel rounded-xl p-4 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-sm font-semibold text-slate-200">
                  <Brain className="w-4 h-4 text-purple-400" />
                  <span>Advisory AI Analyst Summary</span>
                </div>
                <button
                  type="button"
                  onClick={handleGenerateAi}
                  disabled={aiLoading}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-purple-600/25 hover:bg-purple-600/40 border border-purple-500/40 text-purple-200 text-xs font-medium disabled:opacity-50"
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  {aiLoading ? 'Generating...' : 'Generate AI explanation'}
                </button>
              </div>
              <p className="text-[11px] text-slate-400">
                Advisory only — sends only rule names, matched indicators, and short excerpts. Never alters deterministic scores or status.
              </p>

              {aiError && (
                <div className="rounded-lg border border-amber-500/40 bg-amber-950/25 p-3 text-xs text-amber-200">
                  {aiError}
                </div>
              )}

              {selectedFinding.aiExplanation?.text && (
                <div className="rounded-lg bg-purple-950/20 border border-purple-500/35 p-3.5 space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="px-2 py-0.5 rounded bg-purple-500/20 border border-purple-500/40 text-purple-200 text-[11px] font-semibold">
                      {selectedFinding.aiExplanation.advisoryLabel ||
                        'AI-generated, requires investigator validation'}
                    </span>
                    <span className="font-mono text-[11px] text-slate-400">
                      {selectedFinding.aiExplanation.provider} ({selectedFinding.aiExplanation.model})
                    </span>
                  </div>
                  <div className="text-xs text-slate-200 whitespace-pre-wrap leading-relaxed">
                    {selectedFinding.aiExplanation.text}
                  </div>
                </div>
              )}
            </div>

            {/* Investigator Review Controls */}
            <div className="cyber-panel rounded-xl p-4 space-y-3">
              <h3 className="text-sm font-semibold text-slate-200">Investigator Review & Notes</h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs text-slate-400 mb-1">Review Status</label>
                  <select
                    value={draftStatus}
                    onChange={(e) => setDraftStatus(e.target.value)}
                    className="w-full rounded-lg bg-slate-900 border border-slate-700 px-3 py-2 text-xs text-white"
                  >
                    <option value="Pending Review">Pending Review</option>
                    <option value="Reviewed">Reviewed</option>
                    <option value="Dismissed">Dismissed</option>
                  </select>
                </div>
              </div>
              <div>
                <label className="block text-xs text-slate-400 mb-1">Investigator Notes</label>
                <textarea
                  rows={3}
                  value={draftNotes}
                  onChange={(e) => setDraftNotes(e.target.value)}
                  placeholder="Document validation steps, false-positive rationale, or escalation ticket..."
                  className="w-full rounded-lg bg-slate-900 border border-slate-700 px-3 py-2 text-xs text-white focus:outline-none focus:border-blue-500"
                />
              </div>
              <div className="flex justify-end">
                <button
                  type="button"
                  onClick={handleSaveReview}
                  disabled={saving}
                  className="px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-500 text-white text-xs font-medium disabled:opacity-50"
                >
                  {saving ? 'Saving...' : 'Save Review & Log Audit'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
