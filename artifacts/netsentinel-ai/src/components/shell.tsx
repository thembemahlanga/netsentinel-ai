import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import { Link, useLocation } from 'wouter';
import { useQueryClient } from '@tanstack/react-query';
import {
  useGlobalSearch,
  getGlobalSearchQueryKey,
  useListNotifications,
  getListNotificationsQueryKey,
  useMarkNotificationRead,
  useMarkAllNotificationsRead,
} from '@workspace/api-client-react';
import { Activity, Bell, Bot, Crosshair, Hexagon, Menu, Radar, Search, ShieldHalf, X, Workflow } from 'lucide-react';
import { AnimatePresence, motion } from 'framer-motion';
import { cn } from '@/lib/utils';
import { ago, sevColor, SevBadge, Skel } from '@/lib/ui';
import { AnalystChat } from './analyst-chat';

const NAV = [
  { href: '/', label: 'Live Diagnostics', short: 'Diagnostics', icon: Activity },
  { href: '/threats', label: 'Threat Radar', short: 'Threats', icon: Radar },
  { href: '/decoys', label: 'Decoy Grid', short: 'Decoys', icon: Hexagon },
  { href: '/playbooks', label: 'Incident Playbooks', short: 'Playbooks', icon: Workflow },
  { href: '/analyst', label: 'AI Analyst', short: 'Analyst', icon: Bot },
];

const AnalystCtx = createContext<{ open: () => void }>({ open: () => {} });
export const useAnalyst = () => useContext(AnalystCtx);

function sectionName(loc: string) {
  return NAV.find((n) => (n.href === '/' ? loc === '/' : loc.startsWith(n.href)))?.short ?? 'Global';
}

export function Shell({ children }: { children: ReactNode }) {
  const [location] = useLocation();
  const [chatOpen, setChatOpen] = useState(false);
  const [mobileNav, setMobileNav] = useState(false);

  useEffect(() => setMobileNav(false), [location]);

  return (
    <AnalystCtx.Provider value={{ open: () => setChatOpen(true) }}>
      <div className="flex min-h-[100dvh]">
        <aside className="sticky top-0 hidden h-[100dvh] w-[64px] shrink-0 flex-col border-r border-sidebar-border bg-sidebar md:flex xl:w-[220px]">
          <SidebarInner location={location} onChat={() => setChatOpen(true)} />
        </aside>

        <AnimatePresence>
          {mobileNav && (
            <>
              <motion.div className="fixed inset-0 z-40 bg-background/70 backdrop-blur-sm md:hidden" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={() => setMobileNav(false)} />
              <motion.aside className="fixed inset-y-0 left-0 z-50 flex w-[240px] flex-col border-r border-sidebar-border bg-sidebar md:hidden" initial={{ x: -260 }} animate={{ x: 0 }} exit={{ x: -260 }} transition={{ type: 'tween', duration: 0.2 }}>
                <SidebarInner location={location} onChat={() => { setMobileNav(false); setChatOpen(true); }} expanded />
              </motion.aside>
            </>
          )}
        </AnimatePresence>

        <div className="flex min-w-0 flex-1 flex-col">
          <TopBar onMenu={() => setMobileNav(true)} onChat={() => setChatOpen(true)} />
          <main className="min-w-0 flex-1 px-3 py-4 sm:px-5 lg:px-6">
            <motion.div key={location.split('?')[0]} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.25 }}>
              {children}
            </motion.div>
          </main>
        </div>

        <AnimatePresence>
          {chatOpen && (
            <>
              <motion.div className="fixed inset-0 z-40 bg-background/50 backdrop-blur-[2px]" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={() => setChatOpen(false)} />
              <motion.div className="fixed inset-y-0 right-0 z-50 flex w-full flex-col border-l border-primary/25 bg-card sm:w-[440px]" initial={{ x: 460 }} animate={{ x: 0 }} exit={{ x: 460 }} transition={{ type: 'tween', duration: 0.22 }}>
                <div className="flex items-center justify-between border-b border-border px-4 py-3">
                  <div className="flex items-center gap-2">
                    <Bot className="h-4 w-4 text-primary" />
                    <span className="font-display text-sm font-semibold tracking-wide">AI Security Analyst</span>
                  </div>
                  <div className="flex items-center gap-3">
                    <Link href="/analyst" onClick={() => setChatOpen(false)} data-testid="link-analyst-fullscreen" className="font-mono text-[10px] uppercase tracking-wider text-muted-foreground hover:text-primary">Full view</Link>
                    <button data-testid="button-close-analyst" onClick={() => setChatOpen(false)} className="text-muted-foreground hover:text-foreground"><X className="h-4 w-4" /></button>
                  </div>
                </div>
                <div className="min-h-0 flex-1"><AnalystChat section={sectionName(location)} compact /></div>
              </motion.div>
            </>
          )}
        </AnimatePresence>
      </div>
    </AnalystCtx.Provider>
  );
}

function SidebarInner({ location, onChat, expanded }: { location: string; onChat: () => void; expanded?: boolean }) {
  const show = expanded ? '' : 'hidden xl:inline';
  return (
    <>
      <Link href="/" data-testid="link-logo" className="flex h-14 items-center gap-2.5 border-b border-sidebar-border px-4">
        <div className="relative grid h-8 w-8 shrink-0 place-items-center rounded border border-primary/40 bg-primary/10">
          <ShieldHalf className="h-4 w-4 text-primary" />
          <span className="absolute -right-0.5 -top-0.5 h-1.5 w-1.5 rounded-full bg-primary" />
        </div>
        <div className={cn('leading-none', show)}>
          <div className="font-display text-[15px] font-bold tracking-wide text-foreground">NETSENTINEL</div>
          <div className="mt-1 font-mono text-[9px] tracking-[0.25em] text-primary">AUTONOMOUS SOC</div>
        </div>
      </Link>
      <nav className="flex-1 space-y-0.5 p-2">
        {NAV.map((n) => {
          const active = n.href === '/' ? location === '/' : location.startsWith(n.href);
          return (
            <Link key={n.href} href={n.href} data-testid={`link-nav-${n.short.toLowerCase()}`} className={cn('group relative flex items-center gap-3 rounded px-3 py-2.5 text-[13px] transition-colors', active ? 'bg-sidebar-accent text-primary' : 'text-sidebar-foreground hover:bg-sidebar-accent/60 hover:text-foreground')}>
              {active && <motion.span layoutId="nav-active" className="absolute inset-y-1.5 left-0 w-[2px] rounded bg-primary" />}
              <n.icon className="h-4 w-4 shrink-0" />
              <span className={show}>{n.label}</span>
            </Link>
          );
        })}
      </nav>
      <div className="border-t border-sidebar-border p-2">
        <button data-testid="button-open-analyst-sidebar" onClick={onChat} className="flex w-full items-center gap-3 rounded border border-primary/30 bg-primary/[0.06] px-3 py-2.5 text-[13px] text-primary transition-colors hover:bg-primary/15">
          <Crosshair className="h-4 w-4 shrink-0" />
          <span className={show}>Ask the Analyst</span>
        </button>
        <div className={cn('mt-3 px-1 font-mono text-[9.5px] leading-relaxed text-muted-foreground', show)}>
          SOC-EU-2 / shift B<br />analyst: r.okafor
        </div>
      </div>
    </>
  );
}

function TopBar({ onMenu, onChat }: { onMenu: () => void; onChat: () => void }) {
  return (
    <header className="sticky top-0 z-30 flex h-14 items-center gap-2 border-b border-border bg-background/85 px-3 backdrop-blur-md sm:gap-3 sm:px-5">
      <button data-testid="button-mobile-menu" onClick={onMenu} className="text-muted-foreground hover:text-foreground md:hidden"><Menu className="h-5 w-5" /></button>
      <GlobalSearch />
      <div className="ml-auto flex items-center gap-2 sm:gap-3">
        <div data-testid="status-simulation-mode" title="Telemetry, probes and events are generated by the simulation engine" className="hidden items-center gap-2 rounded border border-med/40 bg-med/10 px-2.5 py-1 font-mono text-[10px] uppercase tracking-wider text-med sm:flex">
          <span className="pulse-dot" /> Simulated live data
        </div>
        <div className="grid h-6 place-items-center rounded border border-med/40 bg-med/10 px-1.5 font-mono text-[9px] text-med sm:hidden">SIM</div>
        <Notifications />
        <button data-testid="button-open-analyst" onClick={onChat} className="flex items-center gap-1.5 rounded bg-primary px-2.5 py-1.5 font-mono text-[11px] font-semibold uppercase tracking-wider text-primary-foreground hover:brightness-110">
          <Bot className="h-3.5 w-3.5" /> <span className="hidden sm:inline">Analyst</span>
        </button>
      </div>
    </header>
  );
}

function GlobalSearch() {
  const [, setLocation] = useLocation();
  const [q, setQ] = useState('');
  const [debounced, setDebounced] = useState('');
  const [open, setOpen] = useState(false);
  const boxRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const t = setTimeout(() => setDebounced(q.trim()), 220);
    return () => clearTimeout(t);
  }, [q]);

  useEffect(() => {
    const onDown = (e: MouseEvent) => { if (boxRef.current && !boxRef.current.contains(e.target as Node)) setOpen(false); };
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key === 'k') { e.preventDefault(); inputRef.current?.focus(); setOpen(true); }
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', onDown);
    document.addEventListener('keydown', onKey);
    return () => { document.removeEventListener('mousedown', onDown); document.removeEventListener('keydown', onKey); };
  }, []);

  const { data, isFetching } = useGlobalSearch({ q: debounced }, { query: { enabled: debounced.length >= 2, queryKey: getGlobalSearchQueryKey({ q: debounced }) } });

  const go = (href: string) => { setLocation(href); setOpen(false); setQ(''); };
  const total = data ? data.alerts.length + data.incidents.length + data.threats.length + data.decoys.length : 0;

  return (
    <div ref={boxRef} className="relative w-full max-w-md">
      <div className="flex items-center gap-2 rounded border border-input bg-card/70 px-2.5 py-1.5 focus-within:border-primary/60">
        <Search className="h-3.5 w-3.5 text-muted-foreground" />
        <input ref={inputRef} data-testid="input-global-search" value={q} onChange={(e) => { setQ(e.target.value); setOpen(true); }} onFocus={() => setOpen(true)} placeholder="Search alerts, incidents, IOCs, decoys" className="w-full bg-transparent text-[13px] outline-none placeholder:text-muted-foreground" />
        <kbd className="hidden rounded border border-border px-1 font-mono text-[9px] text-muted-foreground lg:block">CTRL K</kbd>
      </div>
      <AnimatePresence>
        {open && debounced.length >= 2 && (
          <motion.div initial={{ opacity: 0, y: -4 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -4 }} className="absolute left-0 right-0 top-full z-50 mt-1.5 max-h-[70vh] overflow-y-auto rounded border border-popover-border bg-popover shadow-2xl shadow-black/50 sm:right-auto sm:w-[460px]">
            {isFetching && !data && <div className="space-y-2 p-3"><Skel className="h-8" /><Skel className="h-8" /><Skel className="h-8" /></div>}
            {data && total === 0 && <p className="p-6 text-center font-mono text-xs text-muted-foreground">No matches for "{debounced}"</p>}
            {data && total > 0 && (
              <div className="py-1">
                <Group label="Alerts" items={data.alerts.map((a) => ({ id: `a${a.id}`, code: a.code, title: a.title, sev: a.severity, href: `/threats?tab=alerts&alert=${a.id}` }))} go={go} />
                <Group label="Incidents" items={data.incidents.map((i) => ({ id: `i${i.id}`, code: i.code, title: i.title, sev: i.severity, href: `/playbooks?id=${i.id}` }))} go={go} />
                <Group label="Threats" items={data.threats.map((t) => ({ id: `t${t.id}`, code: t.code, title: t.name, sev: t.severity, href: `/threats?threat=${t.id}` }))} go={go} />
                <Group label="Decoys" items={data.decoys.map((d) => ({ id: `d${d.id}`, code: d.ipAddress, title: d.name, sev: '', href: `/decoys?id=${d.id}` }))} go={go} />
              </div>
            )}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

function Group({ label, items, go }: { label: string; items: { id: string; code: string; title: string; sev: string; href: string }[]; go: (h: string) => void }) {
  if (!items.length) return null;
  return (
    <div>
      <div className="label-xs px-3 pb-1 pt-2">{label} / {items.length}</div>
      {items.map((it) => (
        <button key={it.id} data-testid={`search-result-${it.id}`} onClick={() => go(it.href)} className="flex w-full items-center gap-2.5 px-3 py-2 text-left hover:bg-accent">
          <span className="h-4 w-[2px] rounded" style={{ background: it.sev ? sevColor(it.sev) : 'hsl(var(--primary))' }} />
          <span className="w-20 shrink-0 truncate font-mono text-[10.5px] text-muted-foreground">{it.code}</span>
          <span className="truncate text-[13px]">{it.title}</span>
        </button>
      ))}
    </div>
  );
}

function Notifications() {
  const qc = useQueryClient();
  const [, setLocation] = useLocation();
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const { data, isLoading } = useListNotifications({ query: { refetchInterval: 15000, queryKey: getListNotificationsQueryKey() } });
  const markOne = useMarkNotificationRead();
  const markAll = useMarkAllNotificationsRead();
  const refresh = () => qc.invalidateQueries({ queryKey: getListNotificationsQueryKey() });

  useEffect(() => {
    const onDown = (e: MouseEvent) => { if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false); };
    document.addEventListener('mousedown', onDown);
    return () => document.removeEventListener('mousedown', onDown);
  }, []);

  const unread = data?.unreadCount ?? 0;

  return (
    <div ref={ref} className="relative">
      <button data-testid="button-notifications" onClick={() => setOpen((o) => !o)} className={cn('relative grid h-8 w-8 place-items-center rounded border border-border text-muted-foreground transition-colors hover:border-primary/50 hover:text-primary', open && 'border-primary/50 text-primary')}>
        <Bell className="h-4 w-4" />
        {unread > 0 && <span data-testid="badge-unread-count" className="absolute -right-1.5 -top-1.5 grid h-4 min-w-4 place-items-center rounded-full bg-crit px-1 font-mono text-[9px] font-bold text-white">{unread > 99 ? '99+' : unread}</span>}
      </button>
      <AnimatePresence>
        {open && (
          <motion.div initial={{ opacity: 0, y: -4 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -4 }} className="fixed left-2 right-2 top-14 z-50 rounded border border-popover-border bg-popover shadow-2xl shadow-black/60 sm:absolute sm:left-auto sm:right-0 sm:top-full sm:mt-2 sm:w-[380px]">
            <div className="flex items-center justify-between border-b border-border px-3 py-2.5">
              <span className="font-display text-sm font-semibold">Signals <span className="font-mono text-xs text-muted-foreground">{unread} unread</span></span>
              <button data-testid="button-mark-all-read" disabled={!unread || markAll.isPending} onClick={() => markAll.mutate(undefined, { onSuccess: refresh })} className="font-mono text-[10px] uppercase tracking-wider text-primary disabled:opacity-30">Mark all read</button>
            </div>
            <div className="max-h-[60vh] overflow-y-auto">
              {isLoading && <div className="space-y-2 p-3"><Skel className="h-12" /><Skel className="h-12" /></div>}
              {data && data.items.length === 0 && <p className="p-8 text-center font-mono text-xs text-muted-foreground">Quiet perimeter. No notifications.</p>}
              {data?.items.map((n) => (
                <button
                  key={n.id}
                  data-testid={`notification-${n.id}`}
                  onClick={() => {
                    if (!n.read) markOne.mutate({ id: n.id }, { onSuccess: refresh });
                    setOpen(false);
                    setLocation(n.targetRoute || '/');
                  }}
                  className={cn('flex w-full gap-3 border-b border-border/50 px-3 py-2.5 text-left transition-colors hover:bg-accent', n.read && 'opacity-55')}
                >
                  <span className="mt-1.5 h-2 w-2 shrink-0 rounded-full" style={{ background: n.read ? 'transparent' : sevColor(n.severity), boxShadow: `inset 0 0 0 1px ${sevColor(n.severity)}` }} />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="truncate text-[13px] font-medium">{n.title}</span>
                      <SevBadge severity={n.severity} />
                    </div>
                    <p className="mt-0.5 line-clamp-2 text-xs text-muted-foreground">{n.message}</p>
                    <p className="mt-1 font-mono text-[9.5px] text-muted-foreground">{n.category} / {ago(n.createdAt)}</p>
                  </div>
                </button>
              ))}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

export function PageHeader({ kicker, title, right }: { kicker: string; title: string; right?: ReactNode }) {
  return (
    <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
      <div>
        <div className="label-xs !text-primary">{kicker}</div>
        <h1 className="font-display text-2xl font-bold tracking-wide text-foreground sm:text-[28px]">{title}</h1>
      </div>
      {right}
    </div>
  );
}
