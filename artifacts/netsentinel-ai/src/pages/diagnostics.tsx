import { useEffect, useMemo, useRef, useState } from 'react';
import { useLocation } from 'wouter';
import { useQueryClient } from '@tanstack/react-query';
import {
  useGetDashboardOverview,
  getGetDashboardOverviewQueryKey,
  useSimulateDiagnosticsTick,
  useListAlerts,
  getListAlertsQueryKey,
  useListIncidents,
  getListIncidentsQueryKey,
  useCreateAlert,
  useAcknowledgeAlert,
  useResolveAlert,
  getListNotificationsQueryKey,
} from '@workspace/api-client-react';
import type { Alert, GetDashboardOverviewRange, Incident } from '@workspace/api-client-react';
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  Activity,
  AlertTriangle,
  CheckCircle2,
  ChevronRight,
  Pause,
  Play,
  Plus,
  RefreshCw,
  Search,
  Server,
  ShieldAlert,
  X,
  Zap,
} from 'lucide-react';
import { AnimatePresence, motion } from 'framer-motion';
import { cn } from '@/lib/utils';
import {
  ago,
  Btn,
  clock,
  Empty,
  ErrorState,
  Panel,
  Seg,
  sevColor,
  SevBadge,
  Skel,
  StatusPill,
  SEV_ORDER,
} from '@/lib/ui';

const RANGES: { value: GetDashboardOverviewRange; label: string }[] = [
  { value: '15m', label: '15m' },
  { value: '1h', label: '1h' },
  { value: '6h', label: '6h' },
  { value: '24h', label: '24h' },
];

const tipStyle = {
  background: 'hsl(224 34% 8%)',
  border: '1px solid hsl(222 24% 18%)',
  borderRadius: 10,
  fontSize: 12,
};

type BoardRecord =
  | {
      kind: 'alert';
      id: string;
      title: string;
      system: string;
      summary: string;
      badgeLabel: string;
      badgeTone: 'resolved' | 'alert' | 'approval';
      metricText: string;
      alert: Alert;
    }
  | {
      kind: 'incident';
      id: string;
      title: string;
      system: string;
      summary: string;
      badgeLabel: string;
      badgeTone: 'resolved' | 'alert' | 'approval';
      metricText: string;
      incident: Incident;
    };

export default function Diagnostics() {
  const qc = useQueryClient();
  const [, setLocation] = useLocation();
  const [range, setRange] = useState<GetDashboardOverviewRange>('1h');
  const [live, setLive] = useState(true);
  const [metric, setMetric] = useState<'throughputMbps' | 'blockedRequests' | 'anomalyScore' | 'latencyMs'>('throughputMbps');
  const [boardSearch, setBoardSearch] = useState('');
  const [boardFilter, setBoardFilter] = useState<'all' | 'alert' | 'approval' | 'resolved'>('all');
  const [selectedAlert, setSelectedAlert] = useState<Alert | null>(null);
  const [resolveNote, setResolveNote] = useState('');
  const [logModalOpen, setLogModalOpen] = useState(false);

  const telemetryRef = useRef<HTMLDivElement>(null);

  const overviewParams = { range };
  const { data, isLoading, isError, refetch } = useGetDashboardOverview(overviewParams, {
    query: { queryKey: getGetDashboardOverviewQueryKey(overviewParams) },
  });
  const { data: alerts } = useListAlerts(undefined, { query: { queryKey: getListAlertsQueryKey() } });
  const { data: incidents } = useListIncidents(undefined, { query: { queryKey: getListIncidentsQueryKey() } });

  const tick = useSimulateDiagnosticsTick();
  const ackAlert = useAcknowledgeAlert();
  const resolveAlert = useResolveAlert();

  const tickRef = useRef(tick.mutate);
  tickRef.current = tick.mutate;

  const invalidateAll = () => {
    qc.invalidateQueries({ queryKey: getGetDashboardOverviewQueryKey() });
    qc.invalidateQueries({ queryKey: getListAlertsQueryKey() });
    qc.invalidateQueries({ queryKey: getListIncidentsQueryKey() });
    qc.invalidateQueries({ queryKey: getListNotificationsQueryKey() });
  };

  const doTick = () => {
    tickRef.current(undefined, { onSuccess: invalidateAll });
  };
  const doTickRef = useRef(doTick);
  doTickRef.current = doTick;

  useEffect(() => {
    if (!live) return;
    const t = setInterval(() => doTickRef.current(), 8000);
    return () => clearInterval(t);
  }, [live]);

  const s = data?.summary;

  // Build unified NetOps Board records combining live alerts & playbook approvals
  const boardRecords = useMemo<BoardRecord[]>(() => {
    const items: BoardRecord[] = [];

    for (const inc of incidents ?? []) {
      if (inc.pendingActionsCount > 0) {
        items.push({
          kind: 'incident',
          id: `inc-${inc.id}`,
          title: `Approve ${inc.title}`,
          system: inc.affectedAssets[0] ?? inc.playbookName,
          summary: `${inc.pendingActionsCount} proposed response action${inc.pendingActionsCount > 1 ? 's' : ''} awaiting human check before execution.`,
          badgeLabel: 'Awaiting Approval',
          badgeTone: 'approval',
          metricText: `${inc.confidenceScore}% confidence`,
          incident: inc,
        });
      }
    }

    for (const a of alerts ?? []) {
      const isResolved = a.status === 'resolved';
      const healthPct = isResolved ? 99 : a.severity === 'critical' ? 68 : a.severity === 'high' ? 82 : 92;
      items.push({
        kind: 'alert',
        id: `alt-${a.id}`,
        title: a.title,
        system: a.targetAsset,
        summary: a.description,
        badgeLabel: isResolved ? 'Resolved' : a.status === 'acknowledged' ? 'Acknowledged' : 'Alert',
        badgeTone: isResolved ? 'resolved' : a.status === 'acknowledged' ? 'approval' : 'alert',
        metricText: `${healthPct}% health`,
        alert: a,
      });
    }

    const q = boardSearch.trim().toLowerCase();
    return items.filter((r) => {
      if (boardFilter !== 'all' && r.badgeTone !== boardFilter) return false;
      if (!q) return true;
      return (
        r.title.toLowerCase().includes(q) ||
        r.system.toLowerCase().includes(q) ||
        r.summary.toLowerCase().includes(q) ||
        r.badgeLabel.toLowerCase().includes(q)
      );
    });
  }, [alerts, incidents, boardSearch, boardFilter]);

  const triageCount = (s?.activeAlerts ?? 0) + (s?.pendingActions ?? 0);

  return (
    <div className="space-y-8">
      {/* Editorial Hero Header (matches reference screenshot) */}
      <section className="flex flex-col justify-between gap-5 pt-2 md:flex-row md:items-end">
        <div className="max-w-2xl">
          <h1 className="font-display text-[36px] font-bold leading-[1.08] tracking-[-0.03em] text-foreground sm:text-[46px]">
            See the signal before
            <br />
            it becomes impact.
          </h1>
          <p className="mt-3 text-[14.5px] text-muted-foreground">
            One operational view across production health, active deception, human approvals, and the threat horizon.
          </p>
        </div>
        <div className="flex shrink-0 items-center gap-2.5">
          <Btn
            testid="button-refresh-tick"
            variant="ghost"
            onClick={doTick}
            disabled={tick.isPending}
            className="h-10 px-4 text-[13px]"
          >
            <RefreshCw className={cn('h-3.5 w-3.5', tick.isPending && 'animate-spin')} />
            Refresh
          </Btn>
          <Btn
            testid="button-log-signal"
            variant="primary"
            onClick={() => setLogModalOpen(true)}
            className="h-10 px-4 text-[13px]"
          >
            <Plus className="h-4 w-4" />
            Log signal
          </Btn>
        </div>
      </section>

      {isError && !data ? (
        <Panel>
          <ErrorState onRetry={() => refetch()} what="diagnostics" />
        </Panel>
      ) : (
        <>
          {/* 4-Card KPI Row (exact reference layout) */}
          <section className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 xl:grid-cols-4">
            <KpiCard
              testid="card-metric-health"
              label="Fleet health"
              value={s ? `${Math.round(s.networkHealthScore)}%` : null}
              sub="Baseline across assets"
              icon={<Activity className="h-4 w-4 text-ok" />}
              onClick={() => telemetryRef.current?.scrollIntoView({ behavior: 'smooth' })}
            />
            <KpiCard
              testid="card-metric-triage"
              label="Signals to triage"
              value={s ? String(triageCount) : null}
              sub="Alert or approval"
              icon={<AlertTriangle className="h-4 w-4 text-med" />}
              onClick={() => setLocation('/threats?tab=alerts')}
            />
            <KpiCard
              testid="card-metric-decoys"
              label="Decoy triggers"
              value={s ? String(s.triggeredDecoys) : null}
              sub="High-confidence contact"
              icon={<ShieldAlert className="h-4 w-4 text-crit" />}
              onClick={() => setLocation('/decoys')}
            />
            <KpiCard
              testid="card-metric-threats"
              label="Threat horizon"
              value={s ? String(s.activeThreats) : null}
              sub="Urgent radar items"
              icon={<Zap className="h-4 w-4 text-violet" />}
              onClick={() => setLocation('/threats')}
            />
          </section>

          {/* NETOPS BOARD (matches reference 2-column signal cards + search) */}
          <section className="space-y-4">
            <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-end">
              <div>
                <div className="text-[11px] font-semibold uppercase tracking-[0.14em] text-muted-foreground">
                  NetOps Board
                </div>
                <div className="mt-1 text-xs text-muted-foreground">
                  {boardRecords.length} live record{boardRecords.length === 1 ? '' : 's'} in this view
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <Seg
                  testid="seg-board-filter"
                  value={boardFilter}
                  options={[
                    { value: 'all', label: 'All' },
                    { value: 'alert', label: 'Alert' },
                    { value: 'approval', label: 'Approval' },
                    { value: 'resolved', label: 'Resolved' },
                  ]}
                  onChange={(v) => setBoardFilter(v)}
                />
                <div className="flex w-full items-center gap-2 rounded-xl border border-border bg-card px-3 py-2 focus-within:border-foreground/30 sm:w-64">
                  <Search className="h-3.5 w-3.5 text-muted-foreground" />
                  <input
                    data-testid="input-board-search"
                    value={boardSearch}
                    onChange={(e) => setBoardSearch(e.target.value)}
                    placeholder="Search signals, systems, owners..."
                    className="w-full bg-transparent text-xs text-foreground outline-none placeholder:text-muted-foreground"
                  />
                </div>
              </div>
            </div>

            {isLoading && !alerts ? (
              <div className="grid grid-cols-1 gap-3.5 md:grid-cols-2">
                {[0, 1, 2, 3].map((i) => (
                  <Skel key={i} className="h-36 rounded-2xl" />
                ))}
              </div>
            ) : boardRecords.length === 0 ? (
              <Panel>
                <Empty
                  icon={<CheckCircle2 className="h-5 w-5" />}
                  title="No matching signals"
                  hint="Try clearing your search or switching the status filter."
                  action={
                    <Btn
                      testid="button-clear-board-filters"
                      onClick={() => {
                        setBoardSearch('');
                        setBoardFilter('all');
                      }}
                    >
                      Reset filters
                    </Btn>
                  }
                />
              </Panel>
            ) : (
              <div className="grid grid-cols-1 gap-3.5 md:grid-cols-2">
                {boardRecords.map((rec) => (
                  <button
                    key={rec.id}
                    data-testid={`board-card-${rec.id}`}
                    onClick={() => {
                      if (rec.kind === 'incident') {
                        setLocation(`/playbooks?id=${rec.incident.id}`);
                      } else {
                        setSelectedAlert(rec.alert);
                        setResolveNote('');
                      }
                    }}
                    className="group flex flex-col justify-between rounded-2xl border border-border bg-card p-5 text-left transition-all hover:border-foreground/20 hover:bg-card/90"
                  >
                    <div>
                      <div className="flex items-start justify-between gap-3">
                        <h3 className="text-[15px] font-semibold leading-snug text-foreground group-hover:text-white">
                          {rec.title}
                        </h3>
                        <BoardPill tone={rec.badgeTone} label={rec.badgeLabel} />
                      </div>
                      <p className="mt-2.5 line-clamp-2 text-[13px] leading-relaxed text-muted-foreground">
                        <span className="text-foreground/75">{rec.system}</span> · {rec.summary}
                      </p>
                    </div>
                    <div className="mt-5 flex items-center justify-between text-xs text-muted-foreground">
                      <span>{rec.metricText}</span>
                      <ChevronRight className="h-4 w-4 text-muted-foreground/60 transition-transform group-hover:translate-x-0.5 group-hover:text-foreground" />
                    </div>
                  </button>
                ))}
              </div>
            )}
          </section>

          {/* Live Perimeter Telemetry & Node Monitor */}
          <section ref={telemetryRef} className="space-y-4 pt-2">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <div className="text-[11px] font-semibold uppercase tracking-[0.14em] text-muted-foreground">
                  Live Telemetry &amp; Infrastructure
                </div>
                <div className="mt-0.5 text-xs text-muted-foreground">
                  {s ? `${s.packetsPerSec.toLocaleString()} pkt/s · ${s.blockedConnections.toLocaleString()} blocked · MTTD ${s.meanTimeToDetectSec}s` : 'Loading live stream...'}
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <div
                  data-testid="status-live"
                  className={cn(
                    'flex items-center gap-2 rounded-lg border px-3 py-1.5 text-xs font-medium',
                    live ? 'border-ok/35 bg-ok/10 text-ok' : 'border-border bg-card text-muted-foreground',
                  )}
                >
                  <span className={cn('pulse-dot', !live && 'paused')} />
                  {live ? 'Live stream' : 'Paused'}
                  {s && <span className="font-mono text-[11px] text-muted-foreground">{clock(s.lastUpdated)}</span>}
                </div>
                <Btn testid="button-toggle-live" onClick={() => setLive((l) => !l)}>
                  {live ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
                  {live ? 'Pause' : 'Resume'}
                </Btn>
              </div>
            </div>

            <div className="grid gap-4 xl:grid-cols-3">
              <Panel
                title="Perimeter telemetry"
                className="xl:col-span-2"
                right={
                  <Seg
                    testid="seg-range"
                    value={range}
                    options={RANGES}
                    onChange={(v) => setRange(v as GetDashboardOverviewRange)}
                  />
                }
              >
                <div className="mb-3 flex flex-wrap gap-2">
                  {(
                    [
                      ['throughputMbps', 'Throughput Mbps'],
                      ['blockedRequests', 'Blocked req'],
                      ['anomalyScore', 'Anomaly'],
                      ['latencyMs', 'Latency ms'],
                    ] as const
                  ).map(([k, l]) => {
                    const last = data?.telemetry[data.telemetry.length - 1];
                    return (
                      <button
                        key={k}
                        data-testid={`button-metric-${k}`}
                        onClick={() => setMetric(k)}
                        className={cn(
                          'rounded-lg border px-3 py-1.5 text-left transition-colors',
                          metric === k
                            ? 'border-ok/40 bg-ok/10 text-foreground'
                            : 'border-border bg-background/40 text-muted-foreground hover:text-foreground',
                        )}
                      >
                        <div className="text-[10px] uppercase tracking-wider text-muted-foreground">{l}</div>
                        <div className="mt-0.5 font-mono text-sm font-semibold text-foreground">
                          {last ? Number(last[k]).toFixed(k === 'anomalyScore' ? 1 : 0) : '--'}
                        </div>
                      </button>
                    );
                  })}
                </div>
                <div className="h-[220px]">
                  {isLoading ? (
                    <Skel className="h-full" />
                  ) : (
                    <ResponsiveContainer>
                      <AreaChart data={data?.telemetry ?? []} margin={{ left: -18, right: 6, top: 8 }}>
                        <defs>
                          <linearGradient id="nsGrad" x1="0" x2="0" y1="0" y2="1">
                            <stop offset="0%" stopColor="hsl(158 64% 52%)" stopOpacity={0.28} />
                            <stop offset="100%" stopColor="hsl(158 64% 52%)" stopOpacity={0} />
                          </linearGradient>
                        </defs>
                        <CartesianGrid stroke="hsl(222 24% 14%)" strokeDasharray="3 3" vertical={false} />
                        <XAxis
                          dataKey="timestamp"
                          tickFormatter={(v) => clock(v).slice(0, 5)}
                          tick={{ fill: 'hsl(218 14% 55%)', fontSize: 11 }}
                          axisLine={false}
                          tickLine={false}
                          minTickGap={30}
                        />
                        <YAxis
                          tick={{ fill: 'hsl(218 14% 55%)', fontSize: 11 }}
                          axisLine={false}
                          tickLine={false}
                        />
                        <Tooltip contentStyle={tipStyle} labelFormatter={(v) => clock(String(v))} />
                        <Area
                          type="monotone"
                          dataKey={metric}
                          stroke="hsl(158 64% 52%)"
                          strokeWidth={2}
                          fill="url(#nsGrad)"
                          isAnimationActive={false}
                        />
                      </AreaChart>
                    </ResponsiveContainer>
                  )}
                </div>
              </Panel>

              <div className="flex flex-col gap-4">
                <Panel title="Severity distribution">
                  <div className="space-y-3">
                    {SEV_ORDER.map((sev) => {
                      const c = data?.severityBreakdown.find((x) => x.severity === sev)?.count ?? 0;
                      const max = Math.max(1, ...(data?.severityBreakdown.map((x) => x.count) ?? [1]));
                      return (
                        <button
                          key={sev}
                          data-testid={`button-severity-${sev}`}
                          onClick={() => setLocation(`/threats?tab=alerts&severity=${sev}`)}
                          className="group block w-full text-left"
                        >
                          <div className="mb-1 flex justify-between text-xs">
                            <span className="font-medium capitalize" style={{ color: sevColor(sev) }}>
                              {sev}
                            </span>
                            <span className="font-mono text-muted-foreground group-hover:text-foreground">{c}</span>
                          </div>
                          <div className="h-1.5 overflow-hidden rounded-full bg-muted">
                            <div
                              className="h-full origin-left rounded-full transition-transform duration-500"
                              style={{ background: sevColor(sev), transform: `scaleX(${c / max})` }}
                            />
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </Panel>

                <Panel
                  title="Network nodes"
                  right={<span className="text-xs text-muted-foreground">{data?.nodes.length ?? 0} active</span>}
                  bodyClass="p-0"
                >
                  <div className="divide-y divide-border/60">
                    {data?.nodes.map((n) => (
                      <div
                        key={n.id}
                        data-testid={`row-node-${n.id}`}
                        className="flex items-center justify-between gap-2 px-4 py-2.5"
                      >
                        <div className="min-w-0">
                          <div className="flex items-center gap-2 truncate text-xs font-medium text-foreground">
                            <Server className="h-3.5 w-3.5 text-muted-foreground" />
                            {n.name}
                          </div>
                          <div className="text-[11px] text-muted-foreground">
                            {n.region} · {n.cpuPct.toFixed(0)}% CPU · {n.latencyMs.toFixed(0)}ms
                          </div>
                        </div>
                        <StatusPill status={n.status} live={n.status !== 'healthy'} />
                      </div>
                    ))}
                  </div>
                </Panel>
              </div>
            </div>
          </section>
        </>
      )}

      {/* Signal / Alert Detail Drawer */}
      <AnimatePresence>
        {selectedAlert && (
          <>
            <motion.div
              className="fixed inset-0 z-40 bg-black/55 backdrop-blur-[2px]"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setSelectedAlert(null)}
            />
            <motion.div
              className="fixed inset-y-0 right-0 z-50 flex w-full flex-col border-l border-border bg-card shadow-2xl sm:w-[460px]"
              initial={{ x: 480 }}
              animate={{ x: 0 }}
              exit={{ x: 480 }}
              transition={{ type: 'tween', duration: 0.2 }}
            >
              <div className="flex items-center justify-between border-b border-border px-5 py-4">
                <div className="flex items-center gap-2">
                  <span className="font-mono text-xs text-muted-foreground">{selectedAlert.code}</span>
                  <SevBadge severity={selectedAlert.severity} />
                  <StatusPill status={selectedAlert.status} />
                </div>
                <button
                  onClick={() => setSelectedAlert(null)}
                  className="rounded-md p-1 text-muted-foreground hover:bg-secondary hover:text-foreground"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
              <div className="flex-1 space-y-5 overflow-y-auto p-5">
                <div>
                  <h2 className="text-lg font-semibold text-foreground">{selectedAlert.title}</h2>
                  <p className="mt-2 text-sm leading-relaxed text-muted-foreground">{selectedAlert.description}</p>
                </div>

                <div className="grid grid-cols-2 gap-3 rounded-xl border border-border bg-background/50 p-3.5 text-xs">
                  <div>
                    <div className="text-muted-foreground">Target Asset</div>
                    <div className="mt-0.5 font-mono text-foreground">{selectedAlert.targetAsset}</div>
                  </div>
                  <div>
                    <div className="text-muted-foreground">Source IP</div>
                    <div className="mt-0.5 font-mono text-foreground">{selectedAlert.sourceIp}</div>
                  </div>
                  <div>
                    <div className="text-muted-foreground">Protocol</div>
                    <div className="mt-0.5 font-mono text-foreground">{selectedAlert.protocol}</div>
                  </div>
                  <div>
                    <div className="text-muted-foreground">Detected</div>
                    <div className="mt-0.5 text-foreground">{ago(selectedAlert.createdAt)}</div>
                  </div>
                </div>

                <div>
                  <div className="mb-1.5 text-xs font-medium text-muted-foreground">Raw Telemetry Payload</div>
                  <pre className="overflow-x-auto rounded-xl border border-border bg-background p-3 font-mono text-[11px] leading-relaxed text-foreground/85">
                    {selectedAlert.rawPayload}
                  </pre>
                </div>

                {selectedAlert.resolutionNote && (
                  <div className="rounded-xl border border-ok/30 bg-ok/10 p-3 text-xs text-ok">
                    Resolution note: {selectedAlert.resolutionNote}
                  </div>
                )}

                {selectedAlert.status !== 'resolved' && (
                  <div className="space-y-3 border-t border-border pt-4">
                    <textarea
                      value={resolveNote}
                      onChange={(e) => setResolveNote(e.target.value)}
                      placeholder="Optional resolution note..."
                      rows={2}
                      className="w-full rounded-xl border border-border bg-background px-3 py-2 text-xs text-foreground outline-none focus:border-foreground/30"
                    />
                    <div className="flex flex-wrap gap-2">
                      {selectedAlert.status === 'open' && (
                        <Btn
                          testid="button-drawer-ack"
                          disabled={ackAlert.isPending}
                          onClick={() =>
                            ackAlert.mutate(
                              { id: selectedAlert.id },
                              {
                                onSuccess: (updated) => {
                                  setSelectedAlert(updated);
                                  invalidateAll();
                                },
                              },
                            )
                          }
                        >
                          Acknowledge
                        </Btn>
                      )}
                      <Btn
                        testid="button-drawer-resolve"
                        variant="primary"
                        disabled={resolveAlert.isPending}
                        onClick={() =>
                          resolveAlert.mutate(
                            { id: selectedAlert.id, data: { note: resolveNote || undefined } },
                            {
                              onSuccess: (updated) => {
                                setSelectedAlert(updated);
                                invalidateAll();
                              },
                            },
                          )
                        }
                      >
                        Resolve signal
                      </Btn>
                    </div>
                  </div>
                )}
              </div>
            </motion.div>
          </>
        )}
      </AnimatePresence>

      {/* + Log Signal Modal */}
      <AnimatePresence>
        {logModalOpen && (
          <LogSignalModal
            onClose={() => setLogModalOpen(false)}
            onCreated={() => {
              setLogModalOpen(false);
              invalidateAll();
            }}
          />
        )}
      </AnimatePresence>
    </div>
  );
}

function KpiCard({
  testid,
  label,
  value,
  sub,
  icon,
  onClick,
}: {
  testid: string;
  label: string;
  value: string | null;
  sub: string;
  icon: React.ReactNode;
  onClick: () => void;
}) {
  return (
    <button
      data-testid={testid}
      onClick={onClick}
      className="group flex flex-col justify-between rounded-2xl border border-border bg-card p-5 text-left transition-all hover:border-foreground/20"
    >
      <div className="flex items-center justify-between gap-2">
        <span className="text-[13px] font-medium text-muted-foreground">{label}</span>
        {icon}
      </div>
      <div className="mt-3">
        {value !== null ? (
          <div className="font-display text-[32px] font-bold leading-none tracking-tight text-foreground tabular-nums">
            {value}
          </div>
        ) : (
          <Skel className="h-8 w-16" />
        )}
        <div className="mt-2 text-xs text-muted-foreground">{sub}</div>
      </div>
    </button>
  );
}

function BoardPill({ tone, label }: { tone: 'resolved' | 'alert' | 'approval'; label: string }) {
  const styles = {
    resolved: 'border-ok/35 bg-ok/12 text-ok',
    alert: 'border-med/35 bg-med/12 text-med',
    approval: 'border-violet/40 bg-violet/15 text-violet',
  }[tone];
  return (
    <span className={cn('shrink-0 rounded-md border px-2.5 py-0.5 text-[11px] font-medium', styles)}>
      {label}
    </span>
  );
}

function LogSignalModal({ onClose, onCreated }: { onClose: () => void; onCreated: () => void }) {
  const createAlert = useCreateAlert();
  const [title, setTitle] = useState('');
  const [targetAsset, setTargetAsset] = useState('');
  const [severity, setSeverity] = useState<'critical' | 'high' | 'medium' | 'low'>('high');
  const [category, setCategory] = useState('NetOps Signal');
  const [sourceIp, setSourceIp] = useState('10.24.18.55');
  const [description, setDescription] = useState('');

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !targetAsset.trim() || !description.trim()) return;
    createAlert.mutate(
      {
        data: {
          title: title.trim(),
          targetAsset: targetAsset.trim(),
          severity,
          category: category.trim() || 'NetOps Signal',
          sourceIp: sourceIp.trim() || '10.24.0.1',
          description: description.trim(),
        },
      },
      { onSuccess: onCreated },
    );
  };

  return (
    <>
      <motion.div
        className="fixed inset-0 z-50 bg-black/65 backdrop-blur-sm"
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        onClick={onClose}
      />
      <motion.div
        initial={{ opacity: 0, scale: 0.96 }}
        animate={{ opacity: 1, scale: 1 }}
        exit={{ opacity: 0, scale: 0.96 }}
        className="fixed left-1/2 top-1/2 z-50 w-[calc(100%-2rem)] max-w-lg -translate-x-1/2 -translate-y-1/2 rounded-2xl border border-border bg-card p-6 shadow-2xl"
      >
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-lg font-semibold text-foreground">Log operational signal</h2>
            <p className="mt-0.5 text-xs text-muted-foreground">
              Add a new security or NetOps signal directly to the live board.
            </p>
          </div>
          <button onClick={onClose} className="rounded-md p-1 text-muted-foreground hover:text-foreground">
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="mt-5 space-y-3.5">
          <div>
            <label className="mb-1 block text-xs font-medium text-muted-foreground">Signal title</label>
            <input
              data-testid="input-signal-title"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g. Subnet capacity at 92%"
              className="w-full rounded-xl border border-border bg-background px-3 py-2 text-sm text-foreground outline-none focus:border-foreground/30"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-xs font-medium text-muted-foreground">Target system / asset</label>
              <input
                data-testid="input-signal-target"
                required
                value={targetAsset}
                onChange={(e) => setTargetAsset(e.target.value)}
                placeholder="e.g. Region B subnet"
                className="w-full rounded-xl border border-border bg-background px-3 py-2 text-sm text-foreground outline-none focus:border-foreground/30"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-muted-foreground">Severity</label>
              <select
                data-testid="select-signal-severity"
                value={severity}
                onChange={(e) => setSeverity(e.target.value as 'critical' | 'high' | 'medium' | 'low')}
                className="w-full rounded-xl border border-border bg-background px-3 py-2 text-sm text-foreground outline-none focus:border-foreground/30"
              >
                <option value="critical">Critical</option>
                <option value="high">High</option>
                <option value="medium">Medium</option>
                <option value="low">Low</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-xs font-medium text-muted-foreground">Category</label>
              <input
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="w-full rounded-xl border border-border bg-background px-3 py-2 text-sm text-foreground outline-none focus:border-foreground/30"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-muted-foreground">Source IP</label>
              <input
                value={sourceIp}
                onChange={(e) => setSourceIp(e.target.value)}
                className="w-full rounded-xl border border-border bg-background px-3 py-2 font-mono text-sm text-foreground outline-none focus:border-foreground/30"
              />
            </div>
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-muted-foreground">Operational guidance / notes</label>
            <textarea
              data-testid="input-signal-description"
              required
              rows={3}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Describe the observed anomaly and recommended operator check..."
              className="w-full rounded-xl border border-border bg-background px-3 py-2 text-sm text-foreground outline-none focus:border-foreground/30"
            />
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <Btn testid="button-cancel-signal" onClick={onClose}>
              Cancel
            </Btn>
            <Btn testid="button-submit-signal" type="submit" variant="primary" disabled={createAlert.isPending}>
              {createAlert.isPending ? 'Logging...' : 'Log signal'}
            </Btn>
          </div>
        </form>
      </motion.div>
    </>
  );
}
