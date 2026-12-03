import React from 'react';

export function PriorityBadge({ priority }) {
  const styles = {
    CRITICAL: 'bg-rose-500/15 text-rose-300 border-rose-500/45',
    HIGH: 'bg-amber-500/15 text-amber-300 border-amber-500/45',
    MEDIUM: 'bg-cyan-500/15 text-cyan-300 border-cyan-500/45',
    LOW: 'bg-slate-500/15 text-slate-300 border-slate-500/40',
  };
  return (
    <span
      className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded font-mono text-[11px] font-semibold uppercase tracking-wider border ${
        styles[priority] || styles.LOW
      }`}
    >
      <span
        className={`w-1.5 h-1.5 rounded-full ${
          priority === 'CRITICAL'
            ? 'bg-rose-400'
            : priority === 'HIGH'
            ? 'bg-amber-400'
            : priority === 'MEDIUM'
            ? 'bg-cyan-400'
            : 'bg-slate-400'
        }`}
      />
      {priority || 'LOW'}
    </span>
  );
}

export function StatusBadge({ status }) {
  const styles = {
    Open: 'bg-cyan-500/15 text-cyan-300 border-cyan-500/40',
    'In Analysis': 'bg-indigo-500/15 text-indigo-300 border-indigo-500/40',
    'Under Review': 'bg-amber-500/15 text-amber-300 border-amber-500/40',
    Closed: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/40',
    'Pending Review': 'bg-amber-500/15 text-amber-300 border-amber-500/40',
    Reviewed: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/40',
    Dismissed: 'bg-slate-500/15 text-slate-400 border-slate-600/60',
    PASS: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/45',
    FAIL: 'bg-rose-500/15 text-rose-300 border-rose-500/45',
    'TEST INDICATOR': 'bg-violet-500/15 text-violet-300 border-violet-500/45',
    'VERIFIED EXTERNAL': 'bg-cyan-500/15 text-cyan-300 border-cyan-500/45',
  };
  return (
    <span
      className={`inline-flex items-center px-2 py-0.5 rounded font-mono text-[11px] font-medium tracking-wide border ${
        styles[status] || 'bg-slate-800/80 text-slate-300 border-slate-700'
      }`}
    >
      {status}
    </span>
  );
}

export function DataOriginBadge({ isDemo }) {
  if (isDemo) {
    return (
      <span className="inline-flex items-center px-2 py-0.5 rounded font-mono text-[10px] font-semibold uppercase tracking-wider bg-purple-500/15 text-purple-300 border border-purple-500/40">
        SYNTHETIC DEMO
      </span>
    );
  }
  return (
    <span className="inline-flex items-center px-2 py-0.5 rounded font-mono text-[10px] font-semibold uppercase tracking-wider bg-cyan-500/15 text-cyan-300 border border-cyan-500/40">
      USER DATA
    </span>
  );
}
