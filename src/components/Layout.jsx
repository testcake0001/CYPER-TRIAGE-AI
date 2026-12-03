import React, { useEffect, useState } from 'react';
import { NavLink, useLocation } from 'react-router-dom';
import {
  Activity,
  AlertOctagon,
  Clock,
  Cpu,
  FileText,
  FolderKanban,
  HardDrive,
  Lock,
  Menu,
  Settings,
  Shield,
  ShieldAlert,
  Terminal,
  X,
} from 'lucide-react';

const NAV_ITEMS = [
  { to: '/', label: 'Overview', code: '01', icon: Activity },
  { to: '/investigations', label: 'Investigations', code: '02', icon: FolderKanban },
  { to: '/evidence', label: 'Evidence Vault', code: '03', icon: HardDrive },
  { to: '/artifacts', label: 'Artifact Analysis', code: '04', icon: Cpu },
  { to: '/ioc-detection', label: 'IOC Detection', code: '05', icon: ShieldAlert },
  { to: '/findings', label: 'Findings', code: '06', icon: AlertOctagon },
  { to: '/timeline', label: 'Investigation Timeline', code: '07', icon: Clock },
  { to: '/reports', label: 'Reports', code: '08', icon: FileText },
  { to: '/settings', label: 'Settings', code: '09', icon: Settings },
];

export function Layout({ children }) {
  const [mobileOpen, setMobileOpen] = useState(false);
  const [utcTime, setUtcTime] = useState(() => new Date().toISOString().slice(11, 19));
  const location = useLocation();

  useEffect(() => {
    const id = setInterval(() => {
      setUtcTime(new Date().toISOString().slice(11, 19));
    }, 1000);
    return () => clearInterval(id);
  }, []);

  const currentNav =
    NAV_ITEMS.find((n) => (n.to === '/' ? location.pathname === '/' : location.pathname.startsWith(n.to))) ||
    NAV_ITEMS[0];

  const sidebarContent = (
    <div className="flex flex-col h-full bg-[#040812]">
      <div className="px-4 py-4 border-b border-slate-800/90 flex items-center justify-between">
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 rounded-md bg-gradient-to-br from-cyan-500/20 to-blue-600/30 border border-cyan-500/50 flex items-center justify-center">
            <Shield className="w-5 h-5 text-cyan-400" />
          </div>
          <div>
            <div className="text-sm font-bold tracking-wider text-white font-mono">
              CYBER<span className="text-cyan-400">TRIAGE</span>
            </div>
            <div className="text-[10px] text-slate-400 font-mono uppercase tracking-widest">
              FORENSIC OPS // AI
            </div>
          </div>
        </div>
        <button
          type="button"
          className="lg:hidden text-slate-400 hover:text-white"
          onClick={() => setMobileOpen(false)}
          aria-label="Close navigation"
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      <div className="px-4 pt-4 pb-2 flex items-center justify-between text-[10px] font-mono uppercase tracking-widest text-slate-500">
        <span>MODULES</span>
        <span className="text-emerald-400">● READY</span>
      </div>

      <nav className="flex-1 px-2.5 pb-4 space-y-1 overflow-y-auto">
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          return (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.to === '/'}
              onClick={() => setMobileOpen(false)}
              className={({ isActive }) =>
                `group flex items-center gap-2.5 px-3 py-2.5 rounded-md text-xs font-medium transition-all border-l-2 ${
                  isActive
                    ? 'bg-cyan-500/10 text-cyan-200 border-l-cyan-400 border-y border-r border-y-cyan-500/25 border-r-cyan-500/25'
                    : 'text-slate-400 hover:text-slate-100 hover:bg-slate-900/80 border-l-transparent border-y border-r border-transparent'
                }`
              }
            >
              <span className="font-mono text-[10px] text-slate-500 group-hover:text-cyan-400">
                [{item.code}]
              </span>
              <Icon className="w-4 h-4 shrink-0" />
              <span className="truncate flex-1 tracking-tight">{item.label}</span>
            </NavLink>
          );
        })}
      </nav>

      <div className="p-3 border-t border-slate-800/90">
        <div className="rounded-md bg-[#060c1a] border border-slate-800/90 p-3 text-[11px] font-mono space-y-1.5">
          <div className="flex items-center justify-between text-emerald-400">
            <span className="inline-flex items-center gap-1.5 font-semibold">
              <Lock className="w-3 h-3" />
              LOCAL ENCLAVE
            </span>
            <span className="text-[10px] text-slate-500">v1.0</span>
          </div>
          <div className="text-slate-400 text-[10px] leading-relaxed">
            IndexedDB vault · Immutable raw bytes · Zero auto-egress
          </div>
        </div>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen cyber-grid-bg text-slate-100 flex">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:block w-64 shrink-0 border-r border-slate-800/90 sticky top-0 h-screen">
        {sidebarContent}
      </aside>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-black/75"
            onClick={() => setMobileOpen(false)}
          />
          <aside className="relative w-64 border-r border-slate-800 h-full z-10">
            {sidebarContent}
          </aside>
        </div>
      )}

      {/* Main Content */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Top Tactical Command Bar */}
        <header className="sticky top-0 z-30 bg-[#040812]/90 backdrop-blur-md border-b border-slate-800/90 px-4 sm:px-6 py-2.5 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              className="lg:hidden p-1.5 rounded border border-slate-700 text-slate-300 hover:text-white"
              aria-label="Open menu"
            >
              <Menu className="w-4 h-4" />
            </button>
            <div className="flex items-center gap-2 font-mono text-xs truncate">
              <Terminal className="w-3.5 h-3.5 text-cyan-400 shrink-0" />
              <span className="text-slate-500 hidden sm:inline">triage@local-node:</span>
              <span className="text-cyan-300 font-semibold truncate">
                ~/console/{currentNav.label.toLowerCase().replace(/\s+/g, '-')}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2 sm:gap-3 font-mono text-[11px] shrink-0">
            <span className="hidden md:inline-flex items-center gap-1.5 px-2 py-0.5 rounded bg-emerald-500/10 border border-emerald-500/30 text-emerald-300">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-400" />
              SHA-256 VERIFIED
            </span>
            <span className="hidden sm:inline-flex items-center gap-1.5 px-2 py-0.5 rounded bg-slate-900 border border-slate-700/80 text-slate-300">
              IDB: PERSISTENT
            </span>
            <span className="px-2 py-0.5 rounded bg-cyan-500/10 border border-cyan-500/30 text-cyan-300">
              UTC {utcTime}
            </span>
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-6 lg:p-7 max-w-[1460px] w-full mx-auto">
          {children}
        </main>
      </div>
    </div>
  );
}
