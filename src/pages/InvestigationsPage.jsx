import React, { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { FolderPlus, HardDrive, History, ShieldCheck, Trash2 } from 'lucide-react';
import {
  createInvestigation,
  fetchAndIngestSampleFile,
  listAuditLogs,
  listEvidence,
  listFindings,
  listInvestigations,
  reassignEvidenceInvestigation,
  removeDemoInvestigations,
  SAMPLE_FILES,
  updateInvestigationStatus,
} from '../services/triageService.js';
import { getSettings } from '../services/settingsService.js';
import { DataOriginBadge, PriorityBadge, StatusBadge } from '../components/Badges.jsx';
import { EmptyState, ErrorState, LoadingState } from '../components/PageState.jsx';

const STATUS_OPTIONS = ['Open', 'In Analysis', 'Under Review', 'Closed'];

export default function InvestigationsPage() {
  const [investigations, setInvestigations] = useState([]);
  const [allEvidence, setAllEvidence] = useState([]);
  const [selectedId, setSelectedId] = useState('');
  const [detailData, setDetailData] = useState({ evidence: [], findings: [], auditLogs: [] });
  const [detailTab, setDetailTab] = useState('evidence');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [creating, setCreating] = useState(false);

  const [form, setForm] = useState({
    title: '',
    caseId: '',
    investigatorName: getSettings().defaultInvestigator || '',
    description: '',
  });
  const [associateEvId, setAssociateEvId] = useState('');

  const loadAll = useCallback(async (preferredId = null) => {
    setLoading(true);
    setError('');
    try {
      const [invs, evs] = await Promise.all([listInvestigations(), listEvidence()]);
      setInvestigations(invs);
      setAllEvidence(evs);
      const nextId =
        preferredId ||
        (invs.some((i) => i.investigationId === selectedId) ? selectedId : invs[0]?.investigationId || '');
      setSelectedId(nextId);
    } catch (err) {
      setError(err.message || 'Failed to load investigations.');
    } finally {
      setLoading(false);
    }
  }, [selectedId]);

  const loadDetail = useCallback(async (invId) => {
    if (!invId) {
      setDetailData({ evidence: [], findings: [], auditLogs: [] });
      return;
    }
    try {
      const [evidence, findings, auditLogs] = await Promise.all([
        listEvidence(invId),
        listFindings({ investigationId: invId }),
        listAuditLogs(invId),
      ]);
      setDetailData({ evidence, findings, auditLogs });
    } catch (err) {
      setError(err.message || 'Failed to load investigation details.');
    }
  }, []);

  useEffect(() => {
    loadAll();
  }, []);

  useEffect(() => {
    loadDetail(selectedId);
  }, [selectedId, loadDetail]);

  const handleCreate = async (e) => {
    e.preventDefault();
    setCreating(true);
    setError('');
    setNotice('');
    try {
      const created = await createInvestigation(form);
      setForm({
        title: '',
        caseId: '',
        investigatorName: getSettings().defaultInvestigator || '',
        description: '',
      });
      setNotice(`Created investigation ${created.investigationId} (${created.caseId}).`);
      await loadAll(created.investigationId);
      await loadDetail(created.investigationId);
    } catch (err) {
      setError(err.message || 'Failed to create investigation.');
    } finally {
      setCreating(false);
    }
  };

  const handleStatusChange = async (newStatus) => {
    if (!selectedId) return;
    setError('');
    try {
      await updateInvestigationStatus(selectedId, newStatus, getSettings().defaultInvestigator);
      await loadAll(selectedId);
      await loadDetail(selectedId);
      setNotice(`Updated status of ${selectedId} to "${newStatus}".`);
    } catch (err) {
      setError(err.message);
    }
  };

  const handleAssociateEvidence = async () => {
    if (!selectedId || !associateEvId) return;
    setError('');
    try {
      await reassignEvidenceInvestigation(associateEvId, selectedId, getSettings().defaultInvestigator);
      setAssociateEvId('');
      await loadAll(selectedId);
      await loadDetail(selectedId);
      setNotice(`Associated evidence ${associateEvId} with ${selectedId}.`);
    } catch (err) {
      setError(err.message);
    }
  };

  const handleIngestSample = async (sampleFilename) => {
    if (!selectedId) return;
    setError('');
    setNotice('');
    try {
      const ev = await fetchAndIngestSampleFile({
        investigationId: selectedId,
        sampleFilename,
        analyzeImmediately: false,
      });
      await loadAll(selectedId);
      await loadDetail(selectedId);
      setNotice(`Ingested sample ${sampleFilename} as ${ev.evidenceId} (SHA-256 verified).`);
    } catch (err) {
      setError(err.message);
    }
  };

  const handleRemoveDemo = async () => {
    setError('');
    setNotice('');
    try {
      const res = await removeDemoInvestigations(getSettings().defaultInvestigator);
      setSelectedId('');
      await loadAll();
      setNotice(`Removed ${res.removedCount} synthetic demo investigation(s).`);
    } catch (err) {
      setError(err.message || 'Failed to remove demo investigation.');
    }
  };

  const selectedInv = investigations.find((i) => i.investigationId === selectedId);
  const unassociatedToSelected = allEvidence.filter((e) => e.investigationId !== selectedId);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-white">Investigations</h1>
        <p className="text-sm text-slate-400 mt-1">
          Create forensic triage cases, track lifecycle status, associate evidence, and inspect case audit trails.
        </p>
      </div>

      {error && <ErrorState message={error} onRetry={() => loadAll(selectedId)} />}
      {notice && (
        <div className="rounded-xl border border-blue-500/40 bg-blue-950/25 px-4 py-3 text-sm text-blue-200">
          {notice}
        </div>
      )}

      {/* Create Form */}
      <form onSubmit={handleCreate} className="cyber-panel rounded-xl p-5 space-y-4">
        <div className="flex items-center gap-2 text-sm font-semibold text-slate-200">
          <FolderPlus className="w-4 h-4 text-blue-400" />
          <span>Create New Investigation</span>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div>
            <label className="block text-xs text-slate-400 mb-1">Case ID *</label>
            <input
              type="text"
              required
              placeholder="e.g. CASE-2026-042"
              value={form.caseId}
              onChange={(e) => setForm((f) => ({ ...f, caseId: e.target.value }))}
              className="w-full rounded-lg bg-slate-900/90 border border-slate-700 px-3 py-2 text-sm text-white focus:outline-none focus:border-blue-500"
            />
          </div>
          <div>
            <label className="block text-xs text-slate-400 mb-1">Investigation Title *</label>
            <input
              type="text"
              required
              placeholder="Workstation Log Triage"
              value={form.title}
              onChange={(e) => setForm((f) => ({ ...f, title: e.target.value }))}
              className="w-full rounded-lg bg-slate-900/90 border border-slate-700 px-3 py-2 text-sm text-white focus:outline-none focus:border-blue-500"
            />
          </div>
          <div>
            <label className="block text-xs text-slate-400 mb-1">Investigator Name *</label>
            <input
              type="text"
              required
              placeholder="Analyst Name"
              value={form.investigatorName}
              onChange={(e) => setForm((f) => ({ ...f, investigatorName: e.target.value }))}
              className="w-full rounded-lg bg-slate-900/90 border border-slate-700 px-3 py-2 text-sm text-white focus:outline-none focus:border-blue-500"
            />
          </div>
        </div>
        <div className="flex flex-col sm:flex-row gap-3 items-stretch sm:items-end">
          <div className="flex-1">
            <label className="block text-xs text-slate-400 mb-1">Scope / Description</label>
            <input
              type="text"
              placeholder="Authorized evidence copy triage scope and notes..."
              value={form.description}
              onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))}
              className="w-full rounded-lg bg-slate-900/90 border border-slate-700 px-3 py-2 text-sm text-white focus:outline-none focus:border-blue-500"
            />
          </div>
          <button
            type="submit"
            disabled={creating}
            className="px-5 py-2 rounded-lg bg-blue-600 hover:bg-blue-500 text-white text-sm font-medium transition-colors disabled:opacity-50"
          >
            {creating ? 'Creating...' : 'Create Investigation'}
          </button>
        </div>
      </form>

      {loading ? (
        <LoadingState label="Loading investigations..." />
      ) : investigations.length === 0 ? (
        <EmptyState
          title="No Investigations Found"
          description="Create an investigation above or load the synthetic demo case from Overview or Settings."
        />
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Investigation List */}
          <div className="lg:col-span-5 space-y-3">
            {investigations.map((inv) => {
              const active = inv.investigationId === selectedId;
              return (
                <button
                  key={inv.investigationId}
                  type="button"
                  onClick={() => setSelectedId(inv.investigationId)}
                  className={`w-full text-left rounded-xl p-4 border transition-all ${
                    active
                      ? 'bg-blue-950/35 border-blue-500/60 shadow-lg shadow-blue-950/30'
                      : 'cyber-panel hover:border-slate-600'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-xs text-blue-400">
                      {inv.investigationId} · {inv.caseId}
                    </span>
                    <StatusBadge status={inv.status} />
                  </div>
                  <h3 className="text-sm font-semibold text-white mt-1.5">{inv.title}</h3>
                  <div className="flex items-center justify-between mt-2.5 text-xs text-slate-400">
                    <span>Lead: {inv.investigatorName}</span>
                    <DataOriginBadge isDemo={inv.isDemo} />
                  </div>
                </button>
              );
            })}
          </div>

          {/* Investigation Detail */}
          <div className="lg:col-span-7">
            {selectedInv ? (
              <div className="cyber-panel rounded-xl p-5 space-y-5">
                <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3 border-b border-slate-800 pb-4">
                  <div>
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="font-mono text-xs text-blue-400">{selectedInv.investigationId}</span>
                      <span className="text-slate-600">/</span>
                      <span className="font-mono text-xs text-slate-300">{selectedInv.caseId}</span>
                      <DataOriginBadge isDemo={selectedInv.isDemo} />
                    </div>
                    <h2 className="text-lg font-bold text-white mt-1">{selectedInv.title}</h2>
                    <p className="text-xs text-slate-400 mt-1">
                      {selectedInv.description || 'No description provided.'}
                    </p>
                  </div>

                  <div className="shrink-0 flex items-end gap-2">
                    {selectedInv.isDemo && (
                      <button
                        type="button"
                        onClick={handleRemoveDemo}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-rose-600/20 hover:bg-rose-600/35 border border-rose-500/40 text-rose-200 text-xs font-medium"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        Remove Demo
                      </button>
                    )}
                    <div>
                      <label className="block text-[11px] text-slate-400 mb-1">Status</label>
                      <select
                        value={selectedInv.status}
                        onChange={(e) => handleStatusChange(e.target.value)}
                        className="rounded-lg bg-slate-900 border border-slate-700 px-3 py-1.5 text-xs text-white focus:outline-none focus:border-blue-500"
                      >
                        {STATUS_OPTIONS.map((opt) => (
                          <option key={opt} value={opt}>
                            {opt}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>
                </div>

                {/* One-click Sample Loader for this Investigation */}
                <div className="rounded-lg bg-slate-900/70 border border-slate-800 p-3 space-y-2">
                  <div className="text-xs font-medium text-slate-300">
                    Quick-Ingest Synthetic Sample Evidence into {selectedInv.caseId}:
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {SAMPLE_FILES.map((s) => (
                      <button
                        key={s.filename}
                        type="button"
                        onClick={() => handleIngestSample(s.filename)}
                        className="px-2.5 py-1 rounded bg-slate-800 hover:bg-blue-600/30 border border-slate-700 hover:border-blue-500/40 text-xs font-mono text-slate-200 transition-colors"
                      >
                        + {s.filename}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Associate Existing Evidence */}
                {unassociatedToSelected.length > 0 && (
                  <div className="flex flex-wrap items-center gap-2 text-xs">
                    <select
                      value={associateEvId}
                      onChange={(e) => setAssociateEvId(e.target.value)}
                      className="flex-1 min-w-[200px] rounded-lg bg-slate-900 border border-slate-700 px-3 py-1.5 text-xs text-white"
                    >
                      <option value="">Associate existing evidence file...</option>
                      {unassociatedToSelected.map((ev) => (
                        <option key={ev.evidenceId} value={ev.evidenceId}>
                          {ev.evidenceId} — {ev.filename} (currently {ev.investigationId})
                        </option>
                      ))}
                    </select>
                    <button
                      type="button"
                      onClick={handleAssociateEvidence}
                      disabled={!associateEvId}
                      className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 disabled:opacity-40"
                    >
                      Associate
                    </button>
                  </div>
                )}

                {/* Detail Tabs */}
                <div className="flex gap-2 border-b border-slate-800">
                  {[
                    { id: 'evidence', label: `Evidence (${detailData.evidence.length})`, icon: HardDrive },
                    { id: 'findings', label: `Findings (${detailData.findings.length})`, icon: ShieldCheck },
                    { id: 'audit', label: `Audit Trail (${detailData.auditLogs.length})`, icon: History },
                  ].map((tab) => {
                    const Icon = tab.icon;
                    return (
                      <button
                        key={tab.id}
                        type="button"
                        onClick={() => setDetailTab(tab.id)}
                        className={`inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium border-b-2 transition-colors ${
                          detailTab === tab.id
                            ? 'border-blue-500 text-blue-300'
                            : 'border-transparent text-slate-400 hover:text-slate-200'
                        }`}
                      >
                        <Icon className="w-3.5 h-3.5" />
                        {tab.label}
                      </button>
                    );
                  })}
                </div>

                {detailTab === 'evidence' && (
                  <div className="space-y-2">
                    {detailData.evidence.length === 0 ? (
                      <p className="text-xs text-slate-500 py-4">
                        No evidence attached yet. Upload files in{' '}
                        <Link to="/evidence" className="text-blue-400 underline">
                          Evidence Vault
                        </Link>{' '}
                        or use the quick-ingest sample buttons above.
                      </p>
                    ) : (
                      detailData.evidence.map((ev) => (
                        <div
                          key={ev.evidenceId}
                          className="rounded-lg bg-slate-900/70 border border-slate-800 p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
                        >
                          <div>
                            <div className="flex items-center gap-2">
                              <span className="font-mono text-xs text-blue-400">{ev.evidenceId}</span>
                              <span className="text-sm font-medium text-white">{ev.filename}</span>
                              <StatusBadge status={ev.lastVerificationResult || 'PASS'} />
                            </div>
                            <div className="text-[11px] font-mono text-slate-500 mt-1 break-all">
                              SHA-256: {ev.sha256}
                            </div>
                          </div>
                          <Link
                            to="/artifacts"
                            className="text-xs text-blue-400 hover:text-blue-300 shrink-0"
                          >
                            Analyze →
                          </Link>
                        </div>
                      ))
                    )}
                  </div>
                )}

                {detailTab === 'findings' && (
                  <div className="space-y-2">
                    {detailData.findings.length === 0 ? (
                      <p className="text-xs text-slate-500 py-4">
                        No findings yet. Run artifact analysis on attached evidence.
                      </p>
                    ) : (
                      detailData.findings.map((f) => (
                        <div
                          key={f.findingId}
                          className="rounded-lg bg-slate-900/70 border border-slate-800 p-3 flex items-center justify-between gap-3"
                        >
                          <div>
                            <div className="flex items-center gap-2">
                              <span className="font-mono text-xs text-blue-400">{f.findingId}</span>
                              <PriorityBadge priority={f.priority} />
                              <StatusBadge status={f.status} />
                            </div>
                            <div className="text-sm font-medium text-slate-100 mt-1">{f.title}</div>
                          </div>
                          <div className="text-right shrink-0">
                            <div className="text-base font-bold font-mono text-white">{f.score}</div>
                            <div className="text-[10px] text-slate-500">SCORE</div>
                          </div>
                        </div>
                      ))
                    )}
                  </div>
                )}

                {detailTab === 'audit' && (
                  <div className="space-y-2 max-h-96 overflow-y-auto pr-1">
                    {detailData.auditLogs.length === 0 ? (
                      <p className="text-xs text-slate-500 py-4">No audit entries for this investigation.</p>
                    ) : (
                      detailData.auditLogs.map((log) => (
                        <div
                          key={log.eventId}
                          className="rounded-lg bg-slate-900/70 border border-slate-800 p-3 text-xs space-y-1"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <div className="flex items-center gap-2">
                              <span className="font-mono text-blue-400">{log.eventId}</span>
                              <span className="font-semibold text-slate-200">{log.action}</span>
                              {log.evidenceId && (
                                <span className="font-mono text-slate-400">({log.evidenceId})</span>
                              )}
                            </div>
                            <StatusBadge status={log.result.startsWith('SUCCESS') || log.result === 'PASS' ? 'PASS' : log.result === 'FAILED' || log.result === 'FAIL' ? 'FAIL' : log.result} />
                          </div>
                          <p className="text-slate-400">{log.details}</p>
                          <div className="text-[11px] font-mono text-slate-500">
                            Actor: {log.actor} · {log.timestamp}
                          </div>
                        </div>
                      ))
                    )}
                  </div>
                )}
              </div>
            ) : null}
          </div>
        </div>
      )}
    </div>
  );
}
