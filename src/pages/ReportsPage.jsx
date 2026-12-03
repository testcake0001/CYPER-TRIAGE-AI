import React, { useCallback, useEffect, useState } from 'react';
import { Brain, Download, FileText, Sparkles } from 'lucide-react';
import {
  listEvidence,
  listFindings,
  listInvestigations,
  listIocMatches,
  listReports,
  saveInvestigationAiSummary,
} from '../services/triageService.js';
import { generateInvestigationAiSummary } from '../services/aiService.js';
import { generateAndDownloadReport, redownloadStoredReport } from '../services/reportService.js';
import { getSettings } from '../services/settingsService.js';
import { DataOriginBadge } from '../components/Badges.jsx';
import { EmptyState, ErrorState, LoadingState } from '../components/PageState.jsx';

export default function ReportsPage() {
  const [investigations, setInvestigations] = useState([]);
  const [selectedInvId, setSelectedInvId] = useState('');
  const [reports, setReports] = useState([]);
  const [previewStats, setPreviewStats] = useState({ evidence: 0, findings: 0, iocs: 0 });
  const [loading, setLoading] = useState(true);
  const [generatingPdf, setGeneratingPdf] = useState(false);
  const [generatingAi, setGeneratingAi] = useState(false);
  const [error, setError] = useState('');
  const [aiError, setAiError] = useState('');
  const [notice, setNotice] = useState('');

  const loadAll = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [invs, rpts] = await Promise.all([listInvestigations(), listReports()]);
      setInvestigations(invs);
      setReports(rpts);
      setSelectedInvId((prev) =>
        prev && invs.some((i) => i.investigationId === prev) ? prev : invs[0]?.investigationId || ''
      );
    } catch (err) {
      setError(err.message || 'Failed to load reports.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  useEffect(() => {
    if (!selectedInvId) return;
    Promise.all([
      listEvidence(selectedInvId),
      listFindings({ investigationId: selectedInvId }),
      listIocMatches({ investigationId: selectedInvId }),
    ]).then(([evs, fnds, iocs]) => {
      setPreviewStats({ evidence: evs.length, findings: fnds.length, iocs: iocs.length });
    });
  }, [selectedInvId, reports]);

  const selectedInv = investigations.find((i) => i.investigationId === selectedInvId);

  const handleGenerateAiSummary = async () => {
    if (!selectedInv) return;
    setGeneratingAi(true);
    setAiError('');
    try {
      const [findings, iocMatches] = await Promise.all([
        listFindings({ investigationId: selectedInv.investigationId }),
        listIocMatches({ investigationId: selectedInv.investigationId }),
      ]);
      const summary = await generateInvestigationAiSummary({
        investigation: selectedInv,
        findings,
        iocMatches,
      });
      await saveInvestigationAiSummary(selectedInv.investigationId, summary);
      setNotice(`Advisory AI summary attached to ${selectedInv.caseId} via ${summary.provider}.`);
      await loadAll();
    } catch (err) {
      setAiError(err.message || 'AI summary generation failed.');
    } finally {
      setGeneratingAi(false);
    }
  };

  const handleGeneratePdf = async () => {
    if (!selectedInvId) return;
    setGeneratingPdf(true);
    setError('');
    setNotice('');
    try {
      const saved = await generateAndDownloadReport(
        selectedInvId,
        getSettings().defaultInvestigator
      );
      setNotice(`Generated & downloaded PDF report ${saved.reportId} for ${saved.caseId}.`);
      await loadAll();
    } catch (err) {
      setError(err.message || 'PDF report generation failed.');
    } finally {
      setGeneratingPdf(false);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-white">Forensic Triage Reports</h1>
        <p className="text-sm text-slate-400 mt-1">
          Generate downloadable PDF reports with jsPDF directly from stored IndexedDB evidence, hashes, IOC results, score explanations, timeline, audit trail, and limitations.
        </p>
      </div>

      {error && <ErrorState message={error} onRetry={loadAll} />}
      {notice && (
        <div className="rounded-xl border border-emerald-500/40 bg-emerald-950/20 px-4 py-3 text-sm text-emerald-200">
          {notice}
        </div>
      )}

      {loading ? (
        <LoadingState label="Loading report generator..." />
      ) : investigations.length === 0 ? (
        <EmptyState
          title="No Investigations Available"
          description="Create an investigation and analyze evidence before generating a PDF forensic report."
        />
      ) : (
        <>
          <div className="cyber-panel rounded-xl p-5 space-y-5">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
              <div className="space-y-1">
                <label className="block text-xs text-slate-400">Select Investigation</label>
                <select
                  value={selectedInvId}
                  onChange={(e) => setSelectedInvId(e.target.value)}
                  className="rounded-lg bg-slate-900 border border-slate-700 px-3 py-2 text-sm text-white min-w-[280px]"
                >
                  {investigations.map((inv) => (
                    <option key={inv.investigationId} value={inv.investigationId}>
                      {inv.investigationId} — {inv.caseId} ({inv.title})
                    </option>
                  ))}
                </select>
              </div>

              <div className="flex flex-wrap gap-3">
                <button
                  type="button"
                  onClick={handleGenerateAiSummary}
                  disabled={generatingAi || !selectedInv}
                  className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-purple-600/25 hover:bg-purple-600/40 border border-purple-500/40 text-purple-200 text-sm font-medium disabled:opacity-50"
                >
                  <Sparkles className="w-4 h-4" />
                  {generatingAi ? 'Generating AI...' : 'Generate AI explanation'}
                </button>

                <button
                  type="button"
                  onClick={handleGeneratePdf}
                  disabled={generatingPdf || !selectedInv}
                  className="inline-flex items-center gap-2 px-5 py-2 rounded-lg bg-blue-600 hover:bg-blue-500 text-white text-sm font-medium disabled:opacity-50"
                >
                  <FileText className="w-4 h-4" />
                  {generatingPdf ? 'Building PDF...' : 'Generate PDF'}
                </button>
              </div>
            </div>

            {selectedInv && (
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
                <div className="rounded-lg bg-slate-900/80 border border-slate-800 p-3">
                  <div className="text-slate-400">Case Classification</div>
                  <div className="mt-1">
                    <DataOriginBadge isDemo={selectedInv.isDemo} />
                  </div>
                </div>
                <div className="rounded-lg bg-slate-900/80 border border-slate-800 p-3">
                  <div className="text-slate-400">Evidence Files</div>
                  <div className="text-lg font-mono font-bold text-white mt-0.5">
                    {previewStats.evidence}
                  </div>
                </div>
                <div className="rounded-lg bg-slate-900/80 border border-slate-800 p-3">
                  <div className="text-slate-400">IOC Matches</div>
                  <div className="text-lg font-mono font-bold text-white mt-0.5">
                    {previewStats.iocs}
                  </div>
                </div>
                <div className="rounded-lg bg-slate-900/80 border border-slate-800 p-3">
                  <div className="text-slate-400">Scored Findings</div>
                  <div className="text-lg font-mono font-bold text-white mt-0.5">
                    {previewStats.findings}
                  </div>
                </div>
              </div>
            )}

            {aiError && (
              <div className="rounded-lg border border-amber-500/40 bg-amber-950/25 p-3 text-xs text-amber-200">
                {aiError}
              </div>
            )}

            {selectedInv?.aiSummary?.text && (
              <div className="rounded-xl bg-purple-950/20 border border-purple-500/35 p-4 space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2 text-xs font-semibold text-purple-200">
                    <Brain className="w-4 h-4 text-purple-400" />
                    <span>{selectedInv.aiSummary.advisoryLabel}</span>
                  </div>
                  <span className="font-mono text-[11px] text-slate-400">
                    {selectedInv.aiSummary.provider} ({selectedInv.aiSummary.model})
                  </span>
                </div>
                <p className="text-xs text-slate-200 whitespace-pre-wrap leading-relaxed">
                  {selectedInv.aiSummary.text}
                </p>
              </div>
            )}
          </div>

          {/* Generated Report History */}
          <div className="cyber-panel rounded-xl overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-800">
              <h2 className="text-sm font-semibold text-slate-200">
                Generated Report History ({reports.length})
              </h2>
            </div>
            {reports.length === 0 ? (
              <div className="p-8 text-center text-sm text-slate-400">
                No PDF reports generated yet. Click <strong>Generate PDF</strong> above.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-900/80 text-slate-400 uppercase tracking-wider">
                    <tr>
                      <th className="px-4 py-3">Report ID</th>
                      <th className="px-4 py-3">Case</th>
                      <th className="px-4 py-3">Evidence / Findings / IOCs</th>
                      <th className="px-4 py-3">Generated At</th>
                      <th className="px-4 py-3">Actor</th>
                      <th className="px-4 py-3 text-right">Download</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800/80">
                    {reports.map((rpt) => (
                      <tr key={rpt.reportId} className="hover:bg-slate-900/40">
                        <td className="px-4 py-3 font-mono text-blue-400 font-medium">
                          {rpt.reportId}
                        </td>
                        <td className="px-4 py-3 text-white font-medium">
                          {rpt.caseId} ({rpt.investigationId})
                        </td>
                        <td className="px-4 py-3 font-mono text-slate-300">
                          {rpt.evidenceCount} files · {rpt.findingCount} findings · {rpt.iocMatchCount} IOCs
                        </td>
                        <td className="px-4 py-3 font-mono text-slate-400">
                          {new Date(rpt.generatedAt).toLocaleString()}
                        </td>
                        <td className="px-4 py-3 text-slate-300">{rpt.generatedBy}</td>
                        <td className="px-4 py-3 text-right">
                          <button
                            type="button"
                            onClick={() => redownloadStoredReport(rpt)}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-200 font-medium"
                          >
                            <Download className="w-3.5 h-3.5 text-blue-400" />
                            Re-download PDF
                          </button>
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
