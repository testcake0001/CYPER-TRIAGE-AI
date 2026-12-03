import React, { useState } from 'react';
import {
  CheckCircle2,
  Database,
  Play,
  RefreshCw,
  ShieldAlert,
  Sparkles,
  Trash2,
  XCircle,
} from 'lucide-react';
import { getProviderStatuses, testAiProvider } from '../services/aiService.js';
import { getSettings, updateSettings } from '../services/settingsService.js';
import {
  loadFullDemoWorkflow,
  removeDemoInvestigations,
  resetAllLocalData,
} from '../services/triageService.js';

export default function SettingsPage() {
  const [settings, setSettings] = useState(() => getSettings());
  const [providers] = useState(() => getProviderStatuses());
  const [testingId, setTestingId] = useState('');
  const [testResults, setTestResults] = useState({});
  const [demoLoading, setDemoLoading] = useState(false);
  const [confirmReset, setConfirmReset] = useState(false);
  const [statusMsg, setStatusMsg] = useState('');
  const [errorMsg, setErrorMsg] = useState('');

  const handleToggleAi = () => {
    const next = updateSettings({ aiEnabled: !settings.aiEnabled });
    setSettings(next);
  };

  const handleInvestigatorSave = (e) => {
    e.preventDefault();
    const next = updateSettings({ defaultInvestigator: settings.defaultInvestigator });
    setSettings(next);
    setStatusMsg('Default investigator preference saved locally.');
  };

  const handleTestProvider = async (providerId) => {
    setTestingId(providerId);
    setErrorMsg('');
    try {
      const res = await testAiProvider(providerId);
      setTestResults((prev) => ({ ...prev, [providerId]: res }));
    } catch (err) {
      setTestResults((prev) => ({
        ...prev,
        [providerId]: { ok: false, error: err.message, latencyMs: 0 },
      }));
    } finally {
      setTestingId('');
    }
  };

  const handleLoadDemo = async () => {
    setDemoLoading(true);
    setStatusMsg('');
    setErrorMsg('');
    try {
      const res = await loadFullDemoWorkflow();
      setStatusMsg(
        `Demo investigation ${res.investigation.caseId} ready (${res.uploadedCount} new sample evidence file(s) ingested and analyzed).`
      );
    } catch (err) {
      setErrorMsg(err.message || 'Failed to load demo investigation.');
    } finally {
      setDemoLoading(false);
    }
  };

  const handleRemoveDemo = async () => {
    setDemoLoading(true);
    setStatusMsg('');
    setErrorMsg('');
    try {
      const res = await removeDemoInvestigations(settings.defaultInvestigator);
      setStatusMsg(
        res.removedCount > 0
          ? `Removed ${res.removedCount} synthetic demo investigation(s) and associated demo records.`
          : 'No demo investigation was found in IndexedDB.'
      );
    } catch (err) {
      setErrorMsg(err.message || 'Failed to remove demo investigation.');
    } finally {
      setDemoLoading(false);
    }
  };

  const handleReset = async () => {
    setErrorMsg('');
    setStatusMsg('');
    try {
      await resetAllLocalData();
      setConfirmReset(false);
      setStatusMsg('All local IndexedDB tables (investigations, evidence, findings, audit logs, reports) were cleared.');
    } catch (err) {
      setErrorMsg(err.message || 'Failed to reset local data.');
    }
  };

  return (
    <div className="space-y-6 max-w-4xl">
      <div>
        <h1 className="text-2xl font-bold text-white">Settings & AI Providers</h1>
        <p className="text-sm text-slate-400 mt-1">
          Configure local preferences, inspect LLM provider availability (keys are read from environment variables and never displayed), load demo data, or reset IndexedDB.
        </p>
      </div>

      {statusMsg && (
        <div className="rounded-xl border border-emerald-500/40 bg-emerald-950/25 px-4 py-3 text-sm text-emerald-200">
          {statusMsg}
        </div>
      )}
      {errorMsg && (
        <div className="rounded-xl border border-rose-500/40 bg-rose-950/25 px-4 py-3 text-sm text-rose-200">
          {errorMsg}
        </div>
      )}

      {/* General & AI Toggle */}
      <div className="cyber-panel rounded-xl p-5 space-y-5">
        <div className="flex items-center justify-between gap-4">
          <div>
            <h2 className="text-sm font-semibold text-white">Enable AI assistant</h2>
            <p className="text-xs text-slate-400 mt-0.5">
              Advisory-only plain-language summaries triggered manually on findings and reports. Never automatic and never alters deterministic scores.
            </p>
          </div>
          <button
            type="button"
            onClick={handleToggleAi}
            className={`px-4 py-1.5 rounded-full text-xs font-semibold border transition-colors ${
              settings.aiEnabled
                ? 'bg-emerald-500/20 border-emerald-500/50 text-emerald-300'
                : 'bg-slate-800 border-slate-700 text-slate-400'
            }`}
          >
            {settings.aiEnabled ? 'ON' : 'OFF'}
          </button>
        </div>

        <form onSubmit={handleInvestigatorSave} className="pt-4 border-t border-slate-800 flex flex-col sm:flex-row gap-3 items-stretch sm:items-end">
          <div className="flex-1">
            <label className="block text-xs text-slate-400 mb-1">Default Investigator Name</label>
            <input
              type="text"
              value={settings.defaultInvestigator}
              onChange={(e) =>
                setSettings((s) => ({ ...s, defaultInvestigator: e.target.value }))
              }
              className="w-full rounded-lg bg-slate-900 border border-slate-700 px-3 py-2 text-sm text-white"
            />
          </div>
          <button
            type="submit"
            className="px-4 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-xs font-medium text-white"
          >
            Save Preference
          </button>
        </form>
      </div>

      {/* Provider Status Panel */}
      <div className="cyber-panel rounded-xl p-5 space-y-4">
        <div>
          <h2 className="text-sm font-semibold text-white">
            AI Provider Fallback Chain (Groq → Cerebras → Gemini → Mistral → OpenRouter)
          </h2>
          <p className="text-xs text-slate-400 mt-0.5">
            8-second timeout per provider. API key values are never printed or logged.
          </p>
        </div>

        <div className="divide-y divide-slate-800">
          {providers.map((p, idx) => {
            const tr = testResults[p.id];
            return (
              <div
                key={p.id}
                className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
              >
                <div className="space-y-0.5">
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-xs text-slate-500">#{idx + 1}</span>
                    <span className="text-sm font-semibold text-white">{p.name}</span>
                    <span
                      className={`px-2 py-0.5 rounded text-[11px] font-medium border ${
                        p.configured
                          ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/40'
                          : 'bg-slate-800 text-slate-400 border-slate-700'
                      }`}
                    >
                      {p.configured ? 'Key Configured' : 'Not Configured'}
                    </span>
                  </div>
                  <div className="text-xs font-mono text-slate-400">
                    Model: {p.model} · Env: {p.envKeyName}
                  </div>
                  {tr && (
                    <div
                      className={`text-xs flex items-center gap-1.5 mt-1 ${
                        tr.ok ? 'text-emerald-300' : 'text-rose-300'
                      }`}
                    >
                      {tr.ok ? (
                        <CheckCircle2 className="w-3.5 h-3.5" />
                      ) : (
                        <XCircle className="w-3.5 h-3.5" />
                      )}
                      <span>
                        {tr.ok
                          ? `Reachable (${tr.latencyMs} ms)`
                          : `${tr.error} (${tr.latencyMs} ms)`}
                      </span>
                    </div>
                  )}
                </div>

                <button
                  type="button"
                  disabled={!p.configured || testingId === p.id}
                  onClick={() => handleTestProvider(p.id)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-blue-600/30 border border-slate-700 hover:border-blue-500/40 text-xs font-medium text-slate-200 disabled:opacity-40"
                >
                  {testingId === p.id ? (
                    <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Play className="w-3.5 h-3.5 text-blue-400" />
                  )}
                  Test provider
                </button>
              </div>
            );
          })}
        </div>
      </div>

      {/* Demo & Data Management */}
      <div className="cyber-panel rounded-xl p-5 space-y-4">
        <div className="flex items-center gap-2 text-sm font-semibold text-white">
          <Database className="w-4 h-4 text-blue-400" />
          <span>Local Data & Synthetic Demo Controls</span>
        </div>

        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-lg bg-slate-900/70 border border-slate-800 p-4">
          <div>
            <div className="text-sm font-medium text-white">Load demo investigation (CASE-2026-001)</div>
            <div className="text-xs text-slate-400 mt-0.5">
              Creates CASE-2026-001 and ingests + analyzes system_events.csv, app_events.json, and auth_log.txt.
            </div>
          </div>
          <div className="flex flex-wrap gap-2 shrink-0">
            <button
              type="button"
              onClick={handleRemoveDemo}
              disabled={demoLoading}
              className="inline-flex items-center gap-2 px-3 py-2 rounded-lg bg-rose-600/20 hover:bg-rose-600/35 border border-rose-500/40 text-rose-200 text-xs font-medium disabled:opacity-50"
            >
              <Trash2 className="w-3.5 h-3.5" />
              Remove Demo
            </button>
            <button
              type="button"
              onClick={handleLoadDemo}
              disabled={demoLoading}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-purple-600/25 hover:bg-purple-600/40 border border-purple-500/40 text-purple-200 text-xs font-medium disabled:opacity-50"
            >
              <Sparkles className="w-4 h-4" />
              {demoLoading ? 'Loading...' : 'Load demo investigation'}
            </button>
          </div>
        </div>

        <div className="rounded-lg bg-rose-950/15 border border-rose-500/30 p-4 space-y-3">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <div className="flex items-center gap-1.5 text-sm font-medium text-rose-200">
                <ShieldAlert className="w-4 h-4 text-rose-400" />
                <span>Reset all local data</span>
              </div>
              <div className="text-xs text-rose-300/80 mt-0.5">
                Permanently deletes all investigations, stored evidence bytes, artifacts, findings, reports, and audit logs from IndexedDB.
              </div>
            </div>

            {!confirmReset ? (
              <button
                type="button"
                onClick={() => setConfirmReset(true)}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-rose-600/20 hover:bg-rose-600/35 border border-rose-500/40 text-rose-200 text-xs font-medium shrink-0"
              >
                <Trash2 className="w-3.5 h-3.5" />
                Reset all local data
              </button>
            ) : (
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => setConfirmReset(false)}
                  className="px-3 py-1.5 rounded-lg bg-slate-800 text-slate-300 text-xs"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={handleReset}
                  className="px-3 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-500 text-white text-xs font-semibold"
                >
                  Confirm Permanent Wipe
                </button>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
