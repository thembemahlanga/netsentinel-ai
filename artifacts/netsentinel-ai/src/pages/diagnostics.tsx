import { useEffect, useRef, useState } from 'react';
import { useLocation } from 'wouter';
import { useQueryClient } from '@tanstack/react-query';
import {
  useGetDashboardOverview,
  getGetDashboardOverviewQueryKey,
  useSimulateDiagnosticsTick,
  getListNotificationsQueryKey,
} from '@workspace/api-client-react';
import type { GetDashboardOverviewRange, DashboardSummary } from '@workspace/api-client-react';
import { Area, AreaChart, Bar, BarChart, CartesianGrid, Cell, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { Pause, Play, RefreshCw, Server, ArrowUpRight } from 'lucide-react';
import { cn } from '@/lib/utils';
import { PageHeader } from '@/components/shell';
import { ago, Btn, clock, Empty, ErrorState, Panel, Seg, sevColor, SevBadge, Skel, StatusPill, SEV_ORDER } from '@/lib/ui';

const RANGES: { value: GetDashboardOverviewRange; label: string }[] = [
  { value: '15m', label: '15m' }, { value: '1h', label: '1h' }, { value: '6h', label: '6h' }, { value: '24h', label: '24h' },
];

const tipStyle = { background: 'hsl(214 28% 9%)', border: '1px solid hsl(200 24% 18%)', borderRadius: 4, fontFamily: 'JetBrains Mono', fontSize: 11 };

export default function Diagnostics() {
  const qc = useQueryClient();
  const [, setLocation] = useLocation();
  const [range, setRange] = useState<GetDashboardOverviewRange>('1h');
  const [live, setLive] = useState(true);
  const [metric, setMetric] = useState<'throughputMbps' | 'blockedRequests' | 'anomalyScore' | 'latencyMs'>('throughputMbps');
  const params = { range };
  const { data, isLoading, isError, refetch } = useGetDashboardOverview(params, { query: { queryKey: getGetDashboardOverviewQueryKey(params) } });
  const tick = useSimulateDiagnosticsTick();
  const tickRef = useRef(tick.mutate);
  tickRef.current = tick.mutate;

  const doTick = () => {
    tickRef.current(undefined, {
      onSuccess: () => {
        qc.invalidateQueries({ queryKey: getGetDashboardOverviewQueryKey() });
        qc.invalidateQueries({ queryKey: getListNotificationsQueryKey() });
      },
    });
  };
  const doTickRef = useRef(doTick);
  doTickRef.current = doTick;

  useEffect(() => {
    if (!live) return;
    const t = setInterval(() => doTickRef.current(), 5000);
    return () => clearInterval(t);
  }, [live]);

  const s = data?.summary;
  const nodesRef = useRef<HTMLDivElement>(null);
  const chartRef = useRef<HTMLDivElement>(null);

  return (
    <div>
      <PageHeader
        kicker="Command overview"
        title="Live Diagnostics"
        right={
          <div className="flex flex-wrap items-center gap-2">
            <div className={cn('flex items-center gap-2 rounded border px-2.5 py-1.5 font-mono text-[10.5px] uppercase tracking-wider', live ? 'border-primary/40 text-primary' : 'border-border text-muted-foreground')} data-testid="status-live">
              <span className={cn('pulse-dot', !live && 'paused')} /> {live ? 'Live / 5s' : 'Paused'}
              {s && <span className="text-muted-foreground normal-case tracking-normal">{clock(s.lastUpdated)}</span>}
            </div>
            <Btn testid="button-toggle-live" onClick={() => setLive((l) => !l)}>{live ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}{live ? 'Pause' : 'Resume'}</Btn>
            <Btn testid="button-refresh-tick" variant="primary" onClick={doTick} disabled={tick.isPending}><RefreshCw className={cn('h-3.5 w-3.5', tick.isPending && 'animate-spin')} /> Refresh tick</Btn>
          </div>
        }
      />

      {isError && !data ? (
        <Panel><ErrorState onRetry={() => refetch()} what="diagnostics" /></Panel>
      ) : (
        <div className="space-y-3">
          <MetricStrip s={s} onGo={setLocation} onNodes={() => nodesRef.current?.scrollIntoView({ behavior: 'smooth' })} onChart={() => chartRef.current?.scrollIntoView({ behavior: 'smooth' })} />

          <div className="grid gap-3 xl:grid-cols-3">
            <div ref={chartRef} className="xl:col-span-2">
              <Panel
                title="Perimeter telemetry"
                right={<Seg testid="seg-range" value={range} options={RANGES} onChange={(v) => setRange(v as GetDashboardOverviewRange)} />}
                bodyClass="p-3"
              >
                <div className="mb-2 flex flex-wrap gap-1">
                  {([['throughputMbps', 'Throughput Mbps'], ['blockedRequests', 'Blocked req'], ['anomalyScore', 'Anomaly'], ['latencyMs', 'Latency ms']] as const).map(([k, l]) => {
                    const last = data?.telemetry[data.telemetry.length - 1];
                    return (
                      <button key={k} data-testid={`button-metric-${k}`} onClick={() => setMetric(k)} className={cn('rounded border px-2.5 py-1.5 text-left transition-colors', metric === k ? 'border-primary/50 bg-primary/10' : 'border-border hover:border-primary/30')}>
                        <div className="label-xs">{l}</div>
                        <div className={cn('font-mono text-sm', metric === k ? 'text-primary' : 'text-foreground')}>{last ? Number(last[k]).toFixed(k === 'anomalyScore' ? 2 : 0) : '--'}</div>
                      </button>
                    );
                  })}
                </div>
                <div className="h-[240px]">
                  {isLoading ? <Skel className="h-full" /> : (
                    <ResponsiveContainer>
                      <AreaChart data={data?.telemetry ?? []} margin={{ left: -18, right: 4, top: 8 }}>
                        <defs>
                          <linearGradient id="g1" x1="0" x2="0" y1="0" y2="1">
                            <stop offset="0%" stopColor="hsl(178 100% 48%)" stopOpacity={0.35} />
                            <stop offset="100%" stopColor="hsl(178 100% 48%)" stopOpacity={0} />
                          </linearGradient>
                        </defs>
                        <CartesianGrid stroke="hsl(205 24% 14%)" strokeDasharray="2 4" vertical={false} />
                        <XAxis dataKey="timestamp" tickFormatter={(v) => clock(v).slice(0, 5)} tick={{ fill: 'hsl(200 12% 52%)', fontSize: 10, fontFamily: 'JetBrains Mono' }} axisLine={false} tickLine={false} minTickGap={30} />
                        <YAxis tick={{ fill: 'hsl(200 12% 52%)', fontSize: 10, fontFamily: 'JetBrains Mono' }} axisLine={false} tickLine={false} />
                        <Tooltip contentStyle={tipStyle} labelFormatter={(v) => clock(String(v))} />
                        <Area type="monotone" dataKey={metric} stroke="hsl(178 100% 48%)" strokeWidth={1.75} fill="url(#g1)" isAnimationActive={false} />
                      </AreaChart>
                    </ResponsiveContainer>
                  )}
                </div>
                <div className="mt-2 h-[70px]">
                  {!isLoading && (
                    <ResponsiveContainer>
                      <LineChart data={data?.telemetry ?? []} margin={{ left: 0, right: 4 }}>
                        <Line type="monotone" dataKey="anomalyScore" stroke="hsl(352 92% 60%)" strokeWidth={1.25} dot={false} isAnimationActive={false} />
                        <Line type="monotone" dataKey="latencyMs" stroke="hsl(44 100% 56%)" strokeWidth={1} dot={false} strokeOpacity={0.6} isAnimationActive={false} />
                        <Tooltip contentStyle={tipStyle} labelFormatter={() => ''} />
                      </LineChart>
                    </ResponsiveContainer>
                  )}
                </div>
                <div className="flex gap-4 font-mono text-[10px] text-muted-foreground">
                  <span className="flex items-center gap-1.5"><span className="h-0.5 w-3 bg-crit" />anomaly</span>
                  <span className="flex items-center gap-1.5"><span className="h-0.5 w-3 bg-med" />latency</span>
                </div>
              </Panel>
            </div>

            <div className="grid gap-3">
              <Panel title="Severity distribution">
                {isLoading ? <SkelBars /> : (
                  <div className="space-y-2.5">
                    {SEV_ORDER.map((sev) => {
                      const c = data?.severityBreakdown.find((x) => x.severity === sev)?.count ?? 0;
                      const max = Math.max(1, ...(data?.severityBreakdown.map((x) => x.count) ?? [1]));
                      return (
                        <button key={sev} data-testid={`button-severity-${sev}`} onClick={() => setLocation(`/threats?tab=alerts&severity=${sev}`)} className="group block w-full text-left">
                          <div className="mb-1 flex justify-between font-mono text-[11px]">
                            <span className="uppercase tracking-wider" style={{ color: sevColor(sev) }}>{sev}</span>
                            <span className="text-foreground/80 group-hover:text-primary">{c}</span>
                          </div>
                          <div className="h-1.5 overflow-hidden rounded-full bg-muted">
                            <div className="h-full origin-left rounded-full transition-transform duration-500" style={{ background: sevColor(sev), transform: `scaleX(${c / max})` }} />
                          </div>
                        </button>
                      );
                    })}
                  </div>
                )}
              </Panel>
              <Panel title="Attack categories" bodyClass="p-2">
                <div className="h-[170px]">
                  {isLoading ? <Skel className="h-full" /> : (data?.categoryBreakdown.length ?? 0) === 0 ? <p className="p-6 text-center font-mono text-xs text-muted-foreground">No categories yet</p> : (
                    <ResponsiveContainer>
                      <BarChart data={data?.categoryBreakdown ?? []} layout="vertical" margin={{ left: 4, right: 16 }}>
                        <XAxis type="number" hide />
                        <YAxis type="category" dataKey="category" width={110} tick={{ fill: 'hsl(190 20% 75%)', fontSize: 10.5, fontFamily: 'JetBrains Mono' }} axisLine={false} tickLine={false} />
                        <Tooltip contentStyle={tipStyle} cursor={{ fill: 'hsl(178 100% 48% / 0.06)' }} />
                        <Bar dataKey="count" radius={[0, 2, 2, 0]} barSize={10} isAnimationActive={false}>
                          {(data?.categoryBreakdown ?? []).map((_, i) => <Cell key={i} fill={`hsl(var(--chart-${(i % 5) + 1}))`} />)}
                        </Bar>
                      </BarChart>
                    </ResponsiveContainer>
                  )}
                </div>
              </Panel>
            </div>
          </div>

          <div className="grid gap-3 xl:grid-cols-5">
            <div ref={nodesRef} className="xl:col-span-2">
              <Panel title="Network node monitor" right={<span className="font-mono text-[10px] text-muted-foreground">{data?.nodes.length ?? 0} nodes</span>} bodyClass="p-0">
                {isLoading ? <div className="p-3"><SkelBars /></div> : (
                  <div className="divide-y divide-border/60">
                    {data?.nodes.map((n) => (
                      <div key={n.id} data-testid={`row-node-${n.id}`} className="grid grid-cols-[1fr_auto] items-center gap-2 px-3.5 py-2.5 sm:grid-cols-[1.4fr_1fr_0.7fr_0.7fr]">
                        <div className="min-w-0">
                          <div className="flex items-center gap-2 truncate text-[13px]"><Server className="h-3.5 w-3.5 text-muted-foreground" />{n.name}</div>
                          <div className="font-mono text-[10px] text-muted-foreground">{n.region}</div>
                        </div>
                        <StatusPill status={n.status} live={n.status !== 'healthy'} />
                        <div className="hidden sm:block">
                          <div className="font-mono text-[11px]">{n.cpuPct.toFixed(0)}%<span className="text-muted-foreground"> cpu</span></div>
                          <div className="mt-1 h-1 rounded bg-muted"><div className="h-full origin-left rounded" style={{ transform: `scaleX(${Math.min(1, n.cpuPct / 100)})`, background: n.cpuPct > 80 ? 'hsl(var(--crit))' : 'hsl(var(--primary))' }} /></div>
                        </div>
                        <div className="hidden text-right font-mono text-[11px] sm:block">{n.latencyMs.toFixed(0)}ms<div className="text-[10px] text-muted-foreground">{n.activeConnections.toLocaleString()} conn</div></div>
                      </div>
                    ))}
                  </div>
                )}
              </Panel>
            </div>
            <div className="xl:col-span-3">
              <Panel title="Recent alerts" right={<button data-testid="link-all-alerts" onClick={() => setLocation('/threats?tab=alerts')} className="flex items-center gap-1 font-mono text-[10px] uppercase tracking-wider text-primary">Triage queue <ArrowUpRight className="h-3 w-3" /></button>} bodyClass="p-0">
                {isLoading ? <div className="p-3"><SkelBars /></div> : (data?.recentAlerts.length ?? 0) === 0 ? (
                  <Empty icon={<Server className="h-5 w-5" />} title="Nothing on the wire" hint="No recent alerts in this window." />
                ) : (
                  <div className="divide-y divide-border/60">
                    {data?.recentAlerts.map((a) => (
                      <button key={a.id} data-testid={`row-recent-alert-${a.id}`} onClick={() => setLocation(`/threats?tab=alerts&alert=${a.id}`)} className="grid w-full grid-cols-[auto_1fr_auto] items-center gap-3 px-3.5 py-2.5 text-left transition-colors hover:bg-accent/50">
                        <SevBadge severity={a.severity} />
                        <div className="min-w-0">
                          <div className="truncate text-[13px]">{a.title}</div>
                          <div className="truncate font-mono text-[10px] text-muted-foreground">{a.code} / {a.sourceIp} -&gt; {a.targetAsset}</div>
                        </div>
                        <div className="text-right"><StatusPill status={a.status} live={a.status === 'open'} /><div className="font-mono text-[10px] text-muted-foreground">{ago(a.createdAt)}</div></div>
                      </button>
                    ))}
                  </div>
                )}
              </Panel>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function SkelBars() {
  return <div className="space-y-3">{[0, 1, 2, 3].map((i) => <Skel key={i} className="h-6" />)}</div>;
}

function MetricStrip({ s, onGo, onNodes, onChart }: { s?: DashboardSummary; onGo: (h: string) => void; onNodes: () => void; onChart: () => void }) {
  const health = s?.networkHealthScore ?? 0;
  const cards = [
    { k: 'health', label: 'Network health', value: s ? `${health.toFixed(1)}` : '', unit: '/100', tone: health > 80 ? '--ok' : health > 60 ? '--med' : '--crit', act: onNodes, hero: true },
    { k: 'alerts', label: 'Active alerts', value: s?.activeAlerts, sub: `${s?.criticalAlerts ?? 0} critical`, tone: '--crit', act: () => onGo('/threats?tab=alerts&status=open') },
    { k: 'threats', label: 'Active threats', value: s?.activeThreats, sub: 'radar', tone: '--high', act: () => onGo('/threats?status=active') },
    { k: 'decoys', label: 'Decoys armed', value: s?.activeDecoys, sub: `${s?.triggeredDecoys ?? 0} triggered`, tone: '--primary', act: () => onGo('/decoys') },
    { k: 'incidents', label: 'Open incidents', value: s?.openIncidents, sub: `${s?.pendingActions ?? 0} actions pending`, tone: '--med', act: () => onGo('/playbooks') },
    { k: 'pps', label: 'Packets / sec', value: s?.packetsPerSec.toLocaleString(), sub: `${s?.blockedConnections.toLocaleString() ?? 0} blocked`, tone: '--primary', act: onChart },
    { k: 'mttd', label: 'Mean time to detect', value: s ? `${s.meanTimeToDetectSec.toFixed(1)}` : '', unit: 's', tone: '--low', act: () => onGo('/threats?tab=alerts') },
  ];
  return (
    <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-7">
      {cards.map((c, i) => (
        <button
          key={c.k}
          data-testid={`card-metric-${c.k}`}
          onClick={c.act}
          className={cn('panel group rise relative overflow-hidden px-3 py-3 text-left transition-colors hover:border-primary/50', c.hero && 'col-span-2 sm:col-span-1')}
          style={{ animationDelay: `${i * 40}ms` }}
        >
          <span className="absolute inset-x-0 top-0 h-[2px]" style={{ background: `hsl(var(${c.tone}))`, opacity: 0.8 }} />
          <div className="flex items-start justify-between">
            <span className="label-xs">{c.label}</span>
            <ArrowUpRight className="h-3 w-3 text-muted-foreground opacity-0 transition-opacity group-hover:opacity-100" />
          </div>
          {s ? (
            <div className="mt-1.5 font-display text-[26px] font-semibold leading-none tabular-nums" style={{ color: c.hero ? `hsl(var(${c.tone}))` : undefined }}>
              {c.value}<span className="ml-0.5 font-mono text-xs text-muted-foreground">{c.unit}</span>
            </div>
          ) : <Skel className="mt-2 h-6 w-16" />}
          <div className="mt-1 truncate font-mono text-[10px] text-muted-foreground">{c.sub ?? (c.hero ? 'composite score' : 'rolling avg')}</div>
        </button>
      ))}
    </div>
  );
}
