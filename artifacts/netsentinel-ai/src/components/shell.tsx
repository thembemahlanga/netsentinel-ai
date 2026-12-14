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
import {
  Activity,
  Bell,
  Fingerprint,
  GitBranch,
  Menu,
  MessageCircle,
  Moon,
  Radar,
  Search,
  Shield,
  Sun,
  X,
} from 'lucide-react';
import { AnimatePresence, motion } from 'framer-motion';
import { cn } from '@/lib/utils';
import { ago, sevColor, SevBadge, Skel } from '@/lib/ui';
import { AnalystChat } from './analyst-chat';

const NAV = [
  { href: '/', label: 'SOC Live Diagnostics', subtitle: 'NetOps', short: 'Diagnostics', icon: Activity },
  { href: '/decoys', label: 'Decoy Grid', subtitle: 'Deception', short: 'Decoys', icon: Fingerprint },
  { href: '/playbooks', label: 'Incident Playbooks', subtitle: 'Response', short: 'Playbooks', icon: GitBranch },
  { href: '/threats', label: 'Threat Radar', subtitle: 'Shadow Feed', short: 'Threats', icon: Radar },
];

const AnalystCtx = createContext<{ open: () => void }>({ open: () => {} });
export const useAnalyst = () => useContext(AnalystCtx);

function sectionName(loc: string) {
  return NAV.find((n) => (n.href === '/' ? loc === '/' : loc.startsWith(n.href)))?.label ?? 'Command center';
}

export function Shell({ children }: { children: ReactNode }) {
  const [location] = useLocation();
  const [chatOpen, setChatOpen] = useState(false);
  const [mobileNav, setMobileNav] = useState(false);
  const [lightMode, setLightMode] = useState(false);

  useEffect(() => setMobileNav(false), [location]);

  useEffect(() => {
    const root = document.documentElement;
    if (lightMode) {
      root.classList.add('light');
      root.classList.remove('dark');
    } else {
      root.classList.remove('light');
      root.classList.add('dark');
    }
  }, [lightMode]);

  return (
    <AnalystCtx.Provider value={{ open: () => setChatOpen(true) }}>
      <div className="flex min-h-[100dvh] bg-background text-foreground">
        {/* Desktop Sidebar */}
        <aside className="sticky top-0 hidden h-[100dvh] w-[264px] shrink-0 flex-col border-r border-sidebar-border bg-sidebar lg:flex">
          <SidebarInner
            location={location}
            lightMode={lightMode}
            onToggleTheme={() => setLightMode((v) => !v)}
          />
        </aside>

        {/* Mobile / Tablet Slide-out Sidebar */}
        <AnimatePresence>
          {mobileNav && (
            <>
              <motion.div
                className="fixed inset-0 z-40 bg-black/60 backdrop-blur-sm lg:hidden"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                onClick={() => setMobileNav(false)}
              />
              <motion.aside
                className="fixed inset-y-0 left-0 z-50 flex w-[272px] flex-col border-r border-sidebar-border bg-sidebar lg:hidden"
                initial={{ x: -280 }}
                animate={{ x: 0 }}
                exit={{ x: -280 }}
                transition={{ type: 'tween', duration: 0.2 }}
              >
                <SidebarInner
                  location={location}
                  lightMode={lightMode}
                  onToggleTheme={() => setLightMode((v) => !v)}
                  onClose={() => setMobileNav(false)}
                />
              </motion.aside>
            </>
          )}
        </AnimatePresence>

        {/* Main Column */}
        <div className="flex min-w-0 flex-1 flex-col">
          <TopBar location={location} onMenu={() => setMobileNav(true)} />
          <main className="mx-auto w-full max-w-[1280px] min-w-0 flex-1 px-4 pb-20 pt-2 sm:px-8">
            <motion.div
              key={location.split('?')[0]}
              initial={{ opacity: 0, y: 5 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.2 }}
            >
              {children}
            </motion.div>
          </main>
        </div>

        {/* Floating Violet AI Security Analyst Button (matching reference bottom-right FAB) */}
        <button
          data-testid="button-open-analyst"
          onClick={() => setChatOpen(true)}
          title="Open AI Security Analyst"
          className="fixed bottom-6 right-6 z-40 grid h-13 w-13 place-items-center rounded-full bg-violet text-white shadow-xl shadow-violet/35 transition-transform hover:scale-105 active:scale-95"
        >
          <MessageCircle className="h-6 w-6" />
        </button>

        {/* AI Security Analyst Slide-Over Drawer */}
        <AnimatePresence>
          {chatOpen && (
            <>
              <motion.div
                className="fixed inset-0 z-40 bg-black/55 backdrop-blur-[2px]"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                onClick={() => setChatOpen(false)}
              />
              <motion.div
                className="fixed inset-y-0 right-0 z-50 flex w-full flex-col border-l border-border bg-card shadow-2xl sm:w-[440px]"
                initial={{ x: 460 }}
                animate={{ x: 0 }}
                exit={{ x: 460 }}
                transition={{ type: 'tween', duration: 0.22 }}
              >
                <div className="flex items-center justify-between border-b border-border px-5 py-4">
                  <div className="flex items-center gap-2.5">
                    <span className="grid h-8 w-8 place-items-center rounded-full bg-violet/15 text-violet">
                      <MessageCircle className="h-4 w-4" />
                    </span>
                    <div>
                      <div className="text-sm font-semibold text-foreground">AI Security Analyst</div>
                      <div className="text-[11px] text-muted-foreground">Live telemetry &amp; playbook assistant</div>
                    </div>
                  </div>
                  <div className="flex items-center gap-3">
                    <Link
                      href="/analyst"
                      onClick={() => setChatOpen(false)}
                      data-testid="link-analyst-fullscreen"
                      className="text-xs font-medium text-muted-foreground hover:text-foreground"
                    >
                      Full view
                    </Link>
                    <button
                      data-testid="button-close-analyst"
                      onClick={() => setChatOpen(false)}
                      className="rounded-md p-1 text-muted-foreground hover:bg-secondary hover:text-foreground"
                    >
                      <X className="h-4 w-4" />
                    </button>
                  </div>
                </div>
                <div className="min-h-0 flex-1">
                  <AnalystChat section={sectionName(location)} compact />
                </div>
              </motion.div>
            </>
          )}
        </AnimatePresence>
      </div>
    </AnalystCtx.Provider>
  );
}

function SidebarInner({
  location,
  lightMode,
  onToggleTheme,
  onClose,
}: {
  location: string;
  lightMode: boolean;
  onToggleTheme: () => void;
  onClose?: () => void;
}) {
  return (
    <div className="flex h-full flex-col px-4 py-5">
      {/* Brand */}
      <div className="flex items-center justify-between">
        <Link href="/" data-testid="link-logo" className="flex items-center gap-3">
          <div className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-primary text-primary-foreground shadow-sm">
            <Shield className="h-5 w-5" />
          </div>
          <div className="leading-tight">
            <div className="text-[15px] font-semibold tracking-tight text-foreground">NetSentinel AI</div>
            <div className="mt-0.5 text-[12px] text-muted-foreground">Dual Engine Security OS</div>
          </div>
        </Link>
        {onClose && (
          <button onClick={onClose} className="rounded-md p-1 text-muted-foreground hover:text-foreground lg:hidden">
            <X className="h-4 w-4" />
          </button>
        )}
      </div>

      {/* Workspace Signal Nav */}
      <div className="mt-7">
        <div className="mb-2.5 px-2 text-[10px] font-semibold uppercase tracking-[0.14em] text-muted-foreground/80">
          Workspace Signal
        </div>
        <nav className="space-y-1.5">
          {NAV.map((n) => {
            const active = n.href === '/' ? location === '/' : location.startsWith(n.href);
            return (
              <Link
                key={n.href}
                href={n.href}
                data-testid={`link-nav-${n.short.toLowerCase()}`}
                className={cn(
                  'group flex items-center gap-3 rounded-xl px-2.5 py-2.5 transition-all',
                  active
                    ? 'border border-border/90 bg-sidebar-accent text-foreground shadow-sm'
                    : 'border border-transparent text-sidebar-foreground hover:bg-sidebar-accent/50 hover:text-foreground',
                )}
              >
                <div
                  className={cn(
                    'grid h-9 w-9 shrink-0 place-items-center rounded-lg border transition-colors',
                    active
                      ? 'border-primary bg-primary text-primary-foreground'
                      : 'border-border/80 bg-card/80 text-muted-foreground group-hover:text-foreground',
                  )}
                >
                  <n.icon className="h-4 w-4" />
                </div>
                <div className="min-w-0 leading-tight">
                  <div className={cn('truncate text-[13.5px]', active ? 'font-semibold text-foreground' : 'font-medium')}>
                    {n.label}
                  </div>
                  <div className="mt-0.5 truncate text-[11.5px] text-muted-foreground">{n.subtitle}</div>
                </div>
              </Link>
            );
          })}
        </nav>
      </div>

      {/* Dual Engine Status Cards */}
      <div className="mt-6 space-y-2.5">
        <Link
          href="/"
          data-testid="card-engine-one"
          className="block rounded-xl border border-border/80 bg-card/60 px-3.5 py-3 transition-colors hover:border-foreground/20"
        >
          <div className="text-[11px] text-muted-foreground">Engine one</div>
          <div className="mt-1 flex items-center gap-2 text-[13px] font-semibold text-foreground">
            <span className="h-2 w-2 rounded-full bg-ok" />
            Observability live
          </div>
        </Link>
        <Link
          href="/decoys"
          data-testid="card-engine-two"
          className="block rounded-xl border border-border/80 bg-card/60 px-3.5 py-3 transition-colors hover:border-foreground/20"
        >
          <div className="text-[11px] text-muted-foreground">Engine two</div>
          <div className="mt-1 flex items-center gap-2 text-[13px] font-semibold text-foreground">
            <span className="h-2 w-2 rounded-full bg-violet" />
            Deception armed
          </div>
        </Link>
      </div>

      {/* Sidebar Footer */}
      <div className="mt-auto flex items-center justify-between pt-6">
        <div className="text-[11.5px] text-muted-foreground">Africa/Johannesburg</div>
        <button
          data-testid="button-toggle-theme"
          onClick={onToggleTheme}
          title={lightMode ? 'Switch to dark mode' : 'Switch to light mode'}
          className="grid h-9 w-9 place-items-center rounded-xl border border-border bg-card text-muted-foreground transition-colors hover:border-foreground/25 hover:text-foreground"
        >
          {lightMode ? <Moon className="h-4 w-4" /> : <Sun className="h-4 w-4" />}
        </button>
      </div>
    </div>
  );
}

function TopBar({ location, onMenu }: { location: string; onMenu: () => void }) {
  const current = sectionName(location);
  return (
    <header className="sticky top-0 z-30 flex h-14 items-center justify-between gap-3 bg-background/85 px-4 backdrop-blur-md sm:px-8">
      <div className="flex items-center gap-3">
        <button
          data-testid="button-mobile-menu"
          onClick={onMenu}
          className="rounded-lg border border-border p-1.5 text-muted-foreground hover:text-foreground lg:hidden"
        >
          <Menu className="h-4 w-4" />
        </button>
        <div className="flex items-center gap-2 text-xs text-muted-foreground">
          <span className="h-2 w-2 rounded-full bg-ok" />
          <span className="hidden sm:inline">Command center</span>
          <span className="hidden text-muted-foreground/50 sm:inline">/</span>
          <span className="font-medium text-foreground/90">{current}</span>
        </div>
      </div>

      <div className="flex items-center gap-2.5">
        <GlobalSearch />
        <div
          data-testid="status-simulation-mode"
          title="Telemetry, probes and events are generated by the simulated sensor engine"
          className="hidden items-center gap-1.5 rounded-full border border-border bg-card px-2.5 py-1 text-[11px] font-medium text-muted-foreground md:flex"
        >
          <span className="h-1.5 w-1.5 rounded-full bg-med" />
          Simulated data
        </div>
        <Notifications />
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
    const t = setTimeout(() => setDebounced(q.trim()), 200);
    return () => clearTimeout(t);
  }, [q]);

  useEffect(() => {
    const onDown = (e: MouseEvent) => {
      if (boxRef.current && !boxRef.current.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key === 'k') {
        e.preventDefault();
        inputRef.current?.focus();
        setOpen(true);
      }
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', onDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDown);
      document.removeEventListener('keydown', onKey);
    };
  }, []);

  const { data, isFetching } = useGlobalSearch(
    { q: debounced },
    { query: { enabled: debounced.length >= 2, queryKey: getGlobalSearchQueryKey({ q: debounced }) } },
  );

  const go = (href: string) => {
    setLocation(href);
    setOpen(false);
    setQ('');
  };
  const total = data ? data.alerts.length + data.incidents.length + data.threats.length + data.decoys.length : 0;

  return (
    <div ref={boxRef} className="relative w-44 sm:w-64">
      <div className="flex items-center gap-2 rounded-lg border border-border bg-card px-2.5 py-1.5 transition-colors focus-within:border-foreground/30">
        <Search className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
        <input
          ref={inputRef}
          data-testid="input-global-search"
          value={q}
          onChange={(e) => {
            setQ(e.target.value);
            setOpen(true);
          }}
          onFocus={() => setOpen(true)}
          placeholder="Search all..."
          className="w-full bg-transparent text-xs text-foreground outline-none placeholder:text-muted-foreground"
        />
        <kbd className="hidden rounded border border-border px-1 font-mono text-[9px] text-muted-foreground sm:block">
          ⌘K
        </kbd>
      </div>
      <AnimatePresence>
        {open && debounced.length >= 2 && (
          <motion.div
            initial={{ opacity: 0, y: -4 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -4 }}
            className="absolute right-0 top-full z-50 mt-2 max-h-[70vh] w-[320px] overflow-y-auto rounded-xl border border-popover-border bg-popover shadow-2xl shadow-black/50 sm:w-[440px]"
          >
            {isFetching && !data && (
              <div className="space-y-2 p-3">
                <Skel className="h-8" />
                <Skel className="h-8" />
              </div>
            )}
            {data && total === 0 && (
              <p className="p-6 text-center text-xs text-muted-foreground">No matches for "{debounced}"</p>
            )}
            {data && total > 0 && (
              <div className="py-1.5">
                <Group
                  label="Alerts"
                  items={data.alerts.map((a) => ({
                    id: `a${a.id}`,
                    code: a.code,
                    title: a.title,
                    sev: a.severity,
                    href: `/threats?tab=alerts&alert=${a.id}`,
                  }))}
                  go={go}
                />
                <Group
                  label="Incidents"
                  items={data.incidents.map((i) => ({
                    id: `i${i.id}`,
                    code: i.code,
                    title: i.title,
                    sev: i.severity,
                    href: `/playbooks?id=${i.id}`,
                  }))}
                  go={go}
                />
                <Group
                  label="Threats"
                  items={data.threats.map((t) => ({
                    id: `t${t.id}`,
                    code: t.code,
                    title: t.name,
                    sev: t.severity,
                    href: `/threats?threat=${t.id}`,
                  }))}
                  go={go}
                />
                <Group
                  label="Decoys"
                  items={data.decoys.map((d) => ({
                    id: `d${d.id}`,
                    code: d.ipAddress,
                    title: d.name,
                    sev: '',
                    href: `/decoys?id=${d.id}`,
                  }))}
                  go={go}
                />
              </div>
            )}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

function Group({
  label,
  items,
  go,
}: {
  label: string;
  items: { id: string; code: string; title: string; sev: string; href: string }[];
  go: (h: string) => void;
}) {
  if (!items.length) return null;
  return (
    <div>
      <div className="label-xs px-3.5 pb-1 pt-2">
        {label} ({items.length})
      </div>
      {items.map((it) => (
        <button
          key={it.id}
          data-testid={`search-result-${it.id}`}
          onClick={() => go(it.href)}
          className="flex w-full items-center gap-2.5 px-3.5 py-2 text-left transition-colors hover:bg-accent"
        >
          <span
            className="h-3.5 w-1 rounded-full"
            style={{ background: it.sev ? sevColor(it.sev) : 'hsl(var(--violet))' }}
          />
          <span className="w-20 shrink-0 truncate font-mono text-[11px] text-muted-foreground">{it.code}</span>
          <span className="truncate text-[13px] text-foreground">{it.title}</span>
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
  const { data, isLoading } = useListNotifications({
    query: { refetchInterval: 15000, queryKey: getListNotificationsQueryKey() },
  });
  const markOne = useMarkNotificationRead();
  const markAll = useMarkAllNotificationsRead();
  const refresh = () => qc.invalidateQueries({ queryKey: getListNotificationsQueryKey() });

  useEffect(() => {
    const onDown = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener('mousedown', onDown);
    return () => document.removeEventListener('mousedown', onDown);
  }, []);

  const unread = data?.unreadCount ?? 0;

  return (
    <div ref={ref} className="relative">
      <button
        data-testid="button-notifications"
        onClick={() => setOpen((o) => !o)}
        className={cn(
          'relative grid h-8 w-8 place-items-center rounded-lg border border-border bg-card text-muted-foreground transition-colors hover:border-foreground/25 hover:text-foreground',
          open && 'border-foreground/30 text-foreground',
        )}
      >
        <Bell className="h-4 w-4" />
        {unread > 0 && (
          <span
            data-testid="badge-unread-count"
            className="absolute -right-1 -top-1 grid h-4 min-w-4 place-items-center rounded-full bg-violet px-1 font-mono text-[9px] font-bold text-white"
          >
            {unread > 99 ? '99+' : unread}
          </span>
        )}
      </button>
      <AnimatePresence>
        {open && (
          <motion.div
            initial={{ opacity: 0, y: -4 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -4 }}
            className="fixed left-3 right-3 top-14 z-50 rounded-xl border border-popover-border bg-popover shadow-2xl shadow-black/60 sm:absolute sm:left-auto sm:right-0 sm:top-full sm:mt-2 sm:w-[380px]"
          >
            <div className="flex items-center justify-between border-b border-border px-4 py-3">
              <span className="text-sm font-semibold">
                Notifications <span className="ml-1 text-xs font-normal text-muted-foreground">{unread} unread</span>
              </span>
              <button
                data-testid="button-mark-all-read"
                disabled={!unread || markAll.isPending}
                onClick={() => markAll.mutate(undefined, { onSuccess: refresh })}
                className="text-xs font-medium text-violet hover:underline disabled:opacity-35"
              >
                Mark all read
              </button>
            </div>
            <div className="max-h-[60vh] overflow-y-auto">
              {isLoading && (
                <div className="space-y-2 p-3">
                  <Skel className="h-12" />
                  <Skel className="h-12" />
                </div>
              )}
              {data && data.items.length === 0 && (
                <p className="p-8 text-center text-xs text-muted-foreground">No notifications right now.</p>
              )}
              {data?.items.map((n) => (
                <button
                  key={n.id}
                  data-testid={`notification-${n.id}`}
                  onClick={() => {
                    if (!n.read) markOne.mutate({ id: n.id }, { onSuccess: refresh });
                    setOpen(false);
                    setLocation(n.targetRoute || '/');
                  }}
                  className={cn(
                    'flex w-full gap-3 border-b border-border/50 px-4 py-3 text-left transition-colors hover:bg-accent',
                    n.read && 'opacity-55',
                  )}
                >
                  <span
                    className="mt-1.5 h-2 w-2 shrink-0 rounded-full"
                    style={{
                      background: n.read ? 'transparent' : sevColor(n.severity),
                      boxShadow: `inset 0 0 0 1px ${sevColor(n.severity)}`,
                    }}
                  />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="truncate text-[13px] font-medium text-foreground">{n.title}</span>
                      <SevBadge severity={n.severity} />
                    </div>
                    <p className="mt-0.5 line-clamp-2 text-xs text-muted-foreground">{n.message}</p>
                    <p className="mt-1 text-[11px] text-muted-foreground/80">
                      {n.category} · {ago(n.createdAt)}
                    </p>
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

export function PageHeader({
  kicker,
  title,
  subtitle,
  right,
}: {
  kicker?: string;
  title: string;
  subtitle?: string;
  right?: ReactNode;
}) {
  return (
    <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
      <div>
        {kicker && <div className="mb-1 text-xs font-medium text-muted-foreground">{kicker}</div>}
        <h1 className="font-display text-3xl font-bold tracking-tight text-foreground sm:text-4xl">{title}</h1>
        {subtitle && <p className="mt-2 max-w-2xl text-sm text-muted-foreground">{subtitle}</p>}
      </div>
      {right}
    </div>
  );
}
