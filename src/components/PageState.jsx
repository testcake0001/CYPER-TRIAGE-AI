import React from 'react';
import { AlertTriangle, Loader2, Terminal } from 'lucide-react';

export function LoadingState({ label = 'Initializing telemetry stream...' }) {
  return (
    <div className="cyber-panel rounded-lg p-10 flex flex-col items-center justify-center gap-3 text-slate-400 font-mono">
      <Loader2 className="w-6 h-6 text-cyan-400 animate-spin" />
      <p className="text-xs tracking-wide">{label}</p>
    </div>
  );
}

export function ErrorState({ message, onRetry = null }) {
  return (
    <div className="rounded-lg border border-rose-500/45 bg-rose-950/25 p-4 flex items-start justify-between gap-4">
      <div className="flex items-start gap-3">
        <AlertTriangle className="w-5 h-5 text-rose-400 shrink-0 mt-0.5" />
        <div>
          <h4 className="text-xs font-mono uppercase tracking-wider font-semibold text-rose-200">
            Execution Exception
          </h4>
          <p className="text-sm text-rose-300/90 mt-1">{message}</p>
        </div>
      </div>
      {onRetry && (
        <button
          type="button"
          onClick={onRetry}
          className="px-3 py-1.5 rounded bg-rose-500/20 hover:bg-rose-500/30 text-rose-200 text-xs font-mono uppercase tracking-wider border border-rose-500/45 transition-colors"
        >
          Retry
        </button>
      )}
    </div>
  );
}

export function EmptyState({ title, description, action = null }) {
  return (
    <div className="cyber-panel rounded-lg p-10 text-center flex flex-col items-center justify-center">
      <div className="w-11 h-11 rounded-md bg-cyan-500/10 border border-cyan-500/35 flex items-center justify-center mb-3">
        <Terminal className="w-5 h-5 text-cyan-400" />
      </div>
      <h3 className="text-base font-semibold font-mono tracking-tight text-slate-100">{title}</h3>
      <p className="text-sm text-slate-400 max-w-md mt-1.5">{description}</p>
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}
