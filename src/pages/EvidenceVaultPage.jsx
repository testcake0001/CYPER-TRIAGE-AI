import React, { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { CheckCircle2, FileUp, ShieldCheck, UploadCloud, XCircle } from 'lucide-react';
import {
  ensureDemoInvestigation,
  fetchAndIngestSampleFile,
  ingestEvidenceFile,
  listEvidence,
  listInvestigations,
  SAMPLE_FILES,
  verifyEvidenceIntegrity,
} from '../services/triageService.js';
import { getSettings } from '../services/settingsService.js';
import { DataOriginBadge, StatusBadge } from '../components/Badges.jsx';
import { EmptyState, ErrorState, LoadingState } from '../components/PageState.jsx';

export default function EvidenceVaultPage() {
  const [investigations, setInvestigations] = useState([]);
  const [evidence, setEvidence] = useState([]);
  const [selectedInvId, setSelectedInvId] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [dragActive, setDragActive] = useState(false);
  const [progress, setProgress] = useState(null);
  const [verifyFeedback, setVerifyFeedback] = useState(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [invs, evs] = await Promise.all([listInvestigations(), listEvidence()]);
      setInvestigations(invs);
      setEvidence(evs);
      setSelectedInvId((prev) =>
        prev && invs.some((i) => i.investigationId === prev) ? prev : invs[0]?.investigationId || ''
      );
    } catch (err) {
      setError(err.message || 'Failed to load Evidence Vault.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleFiles = async (fileList) => {
    const files = Array.from(fileList || []);
    if (files.length === 0) return;

    setError('');
    setVerifyFeedback(null);

    let targetInv = selectedInvId;
    if (!targetInv) {
      setError('Create or select an investigation before uploading evidence.');
      return;
    }

    for (const file of files) {
      try {
        setProgress({ filename: file.name, pct: 5, step: 'Preparing...' });
        await ingestEvidenceFile({
          investigationId: targetInv,
          file,
          actor: getSettings().defaultInvestigator,
          onProgress: (pct, step) => setProgress({ filename: file.name, pct, step }),
        });
      } catch (err) {
        setError(`Rejected "${file.name}": ${err.message}`);
        setProgress(null);
        await loadData();
        return;
      }
    }

    setProgress(null);
    await loadData();
  };

  const handleSampleUpload = async (sampleFilename) => {
    setError('');
    setVerifyFeedback(null);
    try {
      let targetInv = selectedInvId;
      if (!targetInv) {
        const { investigation } = await ensureDemoInvestigation();
        targetInv = investigation.investigationId;
      }
      setProgress({ filename: sampleFilename, pct: 40, step: 'Fetching sample & hashing...' });
      await fetchAndIngestSampleFile({
        investigationId: targetInv,
        sampleFilename,
        analyzeImmediately: false,
      });
      setProgress(null);
      await loadData();
    } catch (err) {
      setProgress(null);
      setError(err.message || 'Failed to ingest sample file.');
    }
  };

  const handleVerify = async (evidenceId) => {
    setError('');
    try {
      const res = await verifyEvidenceIntegrity(evidenceId, getSettings().defaultInvestigator);
      setVerifyFeedback(res);
      await loadData();
    } catch (err) {
      setError(err.message || 'Integrity verification failed.');
    }
  };

  const invLookup = new Map(investigations.map((i) => [i.investigationId, i]));

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-white">Evidence Vault</h1>
        <p className="text-sm text-slate-400 mt-1">
          Immutable client-side evidence intake (.txt, .csv, .json up to 5 MB). Original bytes are hashed with Web Crypto SHA-256 and never modified.
        </p>
      </div>

      {error && <ErrorState message={error} onRetry={loadData} />}

      {verifyFeedback && (
        <div
          className={`rounded-xl border p-4 flex items-start gap-3 ${
            verifyFeedback.passed
              ? 'border-emerald-500/40 bg-emerald-950/20 text-emerald-200'
              : 'border-rose-500/40 bg-rose-950/20 text-rose-200'
          }`}
        >
          {verifyFeedback.passed ? (
            <CheckCircle2 className="w-5 h-5 text-emerald-400 shrink-0 mt-0.5" />
          ) : (
            <XCircle className="w-5 h-5 text-rose-400 shrink-0 mt-0.5" />
          )}
          <div className="text-xs space-y-1">
            <div className="text-sm font-semibold">
              Integrity Check {verifyFeedback.passed ? 'PASSED' : 'FAILED'} — {verifyFeedback.evidenceId} ({verifyFeedback.filename})
            </div>
            <div className="font-mono break-all">Stored SHA-256: {verifyFeedback.storedSha256}</div>
            <div className="font-mono break-all">Recomputed: {verifyFeedback.recomputedSha256}</div>
          </div>
        </div>
      )}

      {/* Upload Area */}
      <div className="cyber-panel rounded-xl p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-2 text-sm font-semibold text-slate-200">
            <FileUp className="w-4 h-4 text-blue-400" />
            <span>Ingest Forensic Evidence Copy</span>
          </div>
          <div className="flex items-center gap-2">
            <label className="text-xs text-slate-400">Target Investigation:</label>
            <select
              value={selectedInvId}
              onChange={(e) => setSelectedInvId(e.target.value)}
              className="rounded-lg bg-slate-900 border border-slate-700 px-3 py-1.5 text-xs text-white focus:outline-none focus:border-blue-500"
            >
              {investigations.length === 0 ? (
                <option value="">No investigation available</option>
              ) : (
                investigations.map((inv) => (
                  <option key={inv.investigationId} value={inv.investigationId}>
                    {inv.investigationId} — {inv.caseId} ({inv.title})
                  </option>
                ))
              )}
            </select>
          </div>
        </div>

        <div
          onDragOver={(e) => {
            e.preventDefault();
            setDragActive(true);
          }}
          onDragLeave={() => setDragActive(false)}
          onDrop={(e) => {
            e.preventDefault();
            setDragActive(false);
            handleFiles(e.dataTransfer.files);
          }}
          className={`rounded-xl border-2 border-dashed p-8 text-center transition-colors ${
            dragActive
              ? 'border-blue-400 bg-blue-950/30'
              : 'border-slate-700 hover:border-blue-500/60 bg-slate-950/40'
          }`}
        >
          <UploadCloud className="w-8 h-8 text-blue-400 mx-auto mb-2" />
          <p className="text-sm font-medium text-slate-200">
            Drag and drop evidence files here, or browse from disk
          </p>
          <p className="text-xs text-slate-400 mt-1">
            Validated formats: <span className="font-mono text-slate-300">.txt</span>,{' '}
            <span className="font-mono text-slate-300">.csv</span> (with header row),{' '}
            <span className="font-mono text-slate-300">.json</span> (UTF-8, max 5 MB)
          </p>
          <label className="mt-4 inline-block cursor-pointer px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-500 text-white text-xs font-medium transition-colors">
            Select Evidence File
            <input
              type="file"
              accept=".txt,.csv,.json"
              multiple
              className="hidden"
              onChange={(e) => {
                handleFiles(e.target.files);
                e.target.value = '';
              }}
            />
          </label>
        </div>

        {progress && (
          <div className="rounded-lg bg-slate-900 border border-blue-500/30 p-3 space-y-2">
            <div className="flex justify-between text-xs">
              <span className="text-slate-200 font-medium">
                {progress.filename} — {progress.step}
              </span>
              <span className="font-mono text-blue-400">{progress.pct}%</span>
            </div>
            <div className="w-full h-1.5 bg-slate-800 rounded-full overflow-hidden">
              <div
                className="h-full bg-blue-500 transition-all duration-200"
                style={{ width: `${progress.pct}%` }}
              />
            </div>
          </div>
        )}

        {/* One-click Demo Samples */}
        <div className="rounded-lg bg-slate-900/70 border border-slate-800 p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <span className="text-xs text-slate-400">
            One-click synthetic sample upload (into selected investigation, or auto-creates CASE-2026-001):
          </span>
          <div className="flex flex-wrap gap-2">
            {SAMPLE_FILES.map((s) => (
              <button
                key={s.filename}
                type="button"
                onClick={() => handleSampleUpload(s.filename)}
                className="px-2.5 py-1 rounded bg-slate-800 hover:bg-blue-600/30 border border-slate-700 hover:border-blue-500/40 text-xs font-mono text-slate-200 transition-colors"
              >
                + {s.filename}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Vault Inventory Table */}
      {loading ? (
        <LoadingState label="Loading evidence vault..." />
      ) : evidence.length === 0 ? (
        <EmptyState
          title="Evidence Vault is Empty"
          description="Upload a .txt, .csv, or .json evidence file above or click a one-click synthetic sample button."
        />
      ) : (
        <div className="cyber-panel rounded-xl overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-800 flex items-center justify-between">
            <h2 className="text-sm font-semibold text-slate-200">
              Stored Evidence Inventory ({evidence.length})
            </h2>
            <Link to="/artifacts" className="text-xs text-blue-400 hover:text-blue-300">
              Go to Artifact Analysis →
            </Link>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-900/80 text-slate-400 uppercase tracking-wider">
                <tr>
                  <th className="px-4 py-3">Evidence ID</th>
                  <th className="px-4 py-3">Filename</th>
                  <th className="px-4 py-3">Case</th>
                  <th className="px-4 py-3">Size</th>
                  <th className="px-4 py-3">SHA-256 Fingerprint</th>
                  <th className="px-4 py-3">Ingested</th>
                  <th className="px-4 py-3">Integrity</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/80">
                {evidence.map((ev) => {
                  const inv = invLookup.get(ev.investigationId);
                  return (
                    <tr key={ev.evidenceId} className="hover:bg-slate-900/40">
                      <td className="px-4 py-3 font-mono text-blue-400 font-medium">
                        {ev.evidenceId}
                      </td>
                      <td className="px-4 py-3">
                        <div className="font-medium text-white">{ev.filename}</div>
                        <div className="mt-1">
                          <DataOriginBadge isDemo={ev.isDemo} />
                        </div>
                      </td>
                      <td className="px-4 py-3 font-mono text-slate-300">
                        {inv ? inv.caseId : ev.investigationId}
                      </td>
                      <td className="px-4 py-3 font-mono text-slate-300">
                        {ev.sizeBytes.toLocaleString()} B
                      </td>
                      <td className="px-4 py-3 font-mono text-[11px] text-slate-400 max-w-[220px] break-all">
                        {ev.sha256}
                      </td>
                      <td className="px-4 py-3 text-slate-400 whitespace-nowrap">
                        {new Date(ev.ingestedAt).toLocaleString()}
                      </td>
                      <td className="px-4 py-3">
                        <StatusBadge status={ev.lastVerificationResult || 'PASS'} />
                      </td>
                      <td className="px-4 py-3 text-right whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => handleVerify(ev.evidenceId)}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-200 font-medium transition-colors"
                        >
                          <ShieldCheck className="w-3.5 h-3.5 text-emerald-400" />
                          Verify Integrity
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
    </div>
  );
}
