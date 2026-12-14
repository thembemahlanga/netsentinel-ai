import { useEffect, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import {
  useListThreats,
  getListThreatsQueryKey,
  useGetThreat,
  getGetThreatQueryKey,
  useMitigateThreat,
  useListAlerts,
  getListAlertsQueryKey,
  useGetAlert,
  getGetAlertQueryKey,
  useAcknowledgeAlert,
  useResolveAlert,
} from '@workspace/api-client-react';
import type { ListThreatsParams, ListAlertsParams, ListThreatsSeverity, ListThreatsStatus, ListAlertsSeverity, ListAlertsStatus, Threat } from '@workspace/api-client-react';
import { BellOff, CheckCheck, Eye, Radar, Search, ShieldBan, ShieldCheck } from 'lucide-react';
import { cn } from '@/lib/utils';
import { PageHeader } from '@/components/shell';
import { Drawer, Field } from '@/components/drawer';
import { useParamsState } from '@/lib/params';
import { ago, Btn, Empty, ErrorState, Panel, Seg, sevColor, SevBadge, Skel, SkelRows, StatusPill } from '@/lib/ui';

const SEV_OPTS = [{ value: '', label: 'All' }, { value: 'critical', label: 'Crit' }, { value: 'high', label: 'High' }, { value: 'medium', label: 'Med' }, { value: 'low', label: 'Low' }];

function useDebounced(v: string, ms = 250) {
  const [d, setD] = useState(v);
  useEffect(() => { const t = setTimeout(() => setD(v), ms); return () => clearTimeout(t); }, [v, ms]);
  return d;
}

export default function Threats() {
  const { get, set } = useParamsState();
  const tab = get('tab') === 'alerts' ? 'alerts' : 'radar';
  return (
    <div>
      <PageHeader
        kicker="Intelligence and triage"
        title={tab === 'radar' ? 'Threat Radar' : 'Alert Triage'}
        right={<Seg testid="tabs-threats" value={tab} options={[{ value: 'radar', label: 'Threat radar' }, { value: 'alerts', label: 'Alerts' }]} onChange={(v) => set({ tab: v === 'radar' ? null : v, severity: null, status: null, q: null, alert: null, threat: null })} />}
      />
      {tab === 'radar' ? <RadarView /> : <AlertsView />}
    </div>
  );
}

/* ---------------- RADAR ---------------- */
function RadarView() {
  const qc = useQueryClient();
  const { get, set } = useParamsState();
  const severity = get('severity');
  const status = get('status');
  const [q, setQ] = useState(get('q'));
  const dq = useDebounced(q);
  const params: ListThreatsParams = { ...(severity ? { severity: severity as ListThreatsSeverity } : {}), ...(status ? { status: status as ListThreatsStatus } : {}), ...(dq ? { search: dq } : {}) };
  const { data, isLoading, isError, refetch } = useListThreats(params, { query: { queryKey: getListThreatsQueryKey(params) } });
  const mitigate = useMitigateThreat();
  const selected = Number(get('threat')) || 0;
  const doMitigate = (id: number) => mitigate.mutate({ id }, { onSuccess: () => qc.invalidateQueries() });

  return (
    <div className="grid gap-3 lg:grid-cols-[300px_1fr]">
      <Panel title="Radar sweep" className="hidden lg:flex">
        <RadarScope threats={data ?? []} onPick={(id) => set({ threat: String(id) })} />
        <div className="mt-3 grid grid-cols-3 gap-2 text-center">
          {(['active', 'monitoring', 'mitigated'] as const).map((st) => (
            <button key={st} data-testid={`button-radar-status-${st}`} onClick={() => set({ status: status === st ? null : st })} className={cn('rounded border px-1 py-2', status === st ? 'border-primary/50 bg-primary/10' : 'border-border hover:border-primary/30')}>
              <div className="font-display text-lg">{(data ?? []).filter((t) => t.status === st).length}</div>
              <div className="label-xs">{st}</div>
            </button>
          ))}
        </div>
      </Panel>

      <Panel bodyClass="p-0">
        <div className="flex flex-wrap items-center gap-2 border-b border-border p-3">
          <div className="flex min-w-[200px] flex-1 items-center gap-2 rounded border border-input bg-background/60 px-2.5 py-1.5 focus-within:border-primary/60">
            <Search className="h-3.5 w-3.5 text-muted-foreground" />
            <input data-testid="input-threat-search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Indicator, name, technique..." className="w-full bg-transparent text-[13px] outline-none" />
          </div>
          <Seg testid="seg-threat-severity" value={severity} options={SEV_OPTS} onChange={(v) => set({ severity: v || null })} />
          <Seg testid="seg-threat-status" value={status} options={[{ value: '', label: 'All' }, { value: 'active', label: 'Active' }, { value: 'monitoring', label: 'Watch' }, { value: 'mitigated', label: 'Mitigated' }]} onChange={(v) => set({ status: v || null })} />
        </div>
        {isError ? <ErrorState onRetry={() => refetch()} what="threat radar" /> : isLoading ? <div className="p-3"><SkelRows n={7} h="h-12" /></div> : (data?.length ?? 0) === 0 ? (
          <Empty icon={<Radar className="h-5 w-5" />} title="No contacts on the scope" hint="Nothing matches these filters. Widen severity or clear the search." action={<Btn testid="button-clear-threat-filters" onClick={() => { setQ(''); set({ severity: null, status: null }); }}>Clear filters</Btn>} />
        ) : (
          <div className="divide-y divide-border/60">
            <div className="hidden grid-cols-[90px_1fr_1fr_80px_90px_110px] gap-3 px-3.5 py-2 md:grid">
              {['Code', 'Threat', 'Indicator', 'Conf.', 'Status', ''].map((h) => <span key={h} className="label-xs">{h}</span>)}
            </div>
            {data?.map((t, i) => (
              <div key={t.id} data-testid={`row-threat-${t.id}`} onClick={() => set({ threat: String(t.id) })} className="rise grid cursor-pointer grid-cols-[1fr_auto] items-center gap-3 px-3.5 py-2.5 transition-colors hover:bg-accent/40 md:grid-cols-[90px_1fr_1fr_80px_90px_110px]" style={{ animationDelay: `${i * 20}ms`, boxShadow: `inset 2px 0 0 ${sevColor(t.severity)}` }}>
                <span className="hidden font-mono text-[11px] text-muted-foreground md:block">{t.code}</span>
                <div className="min-w-0">
                  <div className="truncate text-[13px] font-medium">{t.name}</div>
                  <div className="flex items-center gap-2 font-mono text-[10px] text-muted-foreground"><SevBadge severity={t.severity} />{t.category} / {t.originCountry}</div>
                </div>
                <div className="hidden min-w-0 md:block"><div className="truncate font-mono text-[11.5px] text-primary/90">{t.indicator}</div><div className="font-mono text-[10px] text-muted-foreground">{t.indicatorType} / {t.hitsCount.toLocaleString()} hits</div></div>
                <span className="hidden font-mono text-[12px] md:block">{t.confidence}%</span>
                <span className="hidden md:block"><StatusPill status={t.status} live={t.status === 'active'} /></span>
                <div className="flex justify-end" onClick={(e) => e.stopPropagation()}>
                  {t.status !== 'mitigated' ? (
                    <Btn testid={`button-mitigate-${t.id}`} variant="danger" disabled={mitigate.isPending && mitigate.variables?.id === t.id} onClick={() => doMitigate(t.id)}><ShieldBan className="h-3 w-3" /> Block</Btn>
                  ) : <span className="flex items-center gap-1 font-mono text-[10px] uppercase text-ok"><ShieldCheck className="h-3 w-3" /> Blocked</span>}
                </div>
              </div>
            ))}
          </div>
        )}
      </Panel>
      <ThreatDrawer id={selected} onClose={() => set({ threat: null })} onMitigate={doMitigate} pending={mitigate.isPending} />
    </div>
  );
}

function RadarScope({ threats, onPick }: { threats: Threat[]; onPick: (id: number) => void }) {
  return (
    <div className="relative mx-auto aspect-square w-full max-w-[260px]">
      <svg viewBox="0 0 200 200" className="absolute inset-0 h-full w-full">
        {[90, 65, 40, 15].map((r) => <circle key={r} cx="100" cy="100" r={r} fill="none" stroke="hsl(178 100% 48% / 0.15)" strokeWidth="0.6" />)}
        <line x1="10" y1="100" x2="190" y2="100" stroke="hsl(178 100% 48% / 0.1)" strokeWidth="0.6" />
        <line x1="100" y1="10" x2="100" y2="190" stroke="hsl(178 100% 48% / 0.1)" strokeWidth="0.6" />
        <g className="radar-sweep">
          <defs><linearGradient id="sw" x1="0" x2="1"><stop offset="0" stopColor="hsl(178 100% 48%)" stopOpacity="0" /><stop offset="1" stopColor="hsl(178 100% 48%)" stopOpacity="0.35" /></linearGradient></defs>
          <path d="M100 100 L190 100 A90 90 0 0 0 163.6 36.4 Z" fill="url(#sw)" />
        </g>
      </svg>
      {threats.slice(0, 40).map((t, i) => {
        const sevR = { critical: 0.2, high: 0.42, medium: 0.64, low: 0.84 }[t.severity] ?? 0.8;
        const ang = ((t.id * 137.5 + i * 11) % 360) * (Math.PI / 180);
        const x = 50 + Math.cos(ang) * sevR * 45;
        const y = 50 + Math.sin(ang) * sevR * 45;
        return (
          <button key={t.id} data-testid={`blip-threat-${t.id}`} title={t.name} onClick={() => onPick(t.id)} className="absolute -translate-x-1/2 -translate-y-1/2 transition-transform hover:scale-150" style={{ left: `${x}%`, top: `${y}%`, color: sevColor(t.severity), opacity: t.status === 'mitigated' ? 0.35 : 1 }}>
            <span className={cn('pulse-dot', t.status !== 'active' && 'paused')} />
          </button>
        );
      })}
    </div>
  );
}

function ThreatDrawer({ id, onClose, onMitigate, pending }: { id: number; onClose: () => void; onMitigate: (id: number) => void; pending: boolean }) {
  const { data: t, isLoading, isError, refetch } = useGetThreat(id, { query: { enabled: !!id, queryKey: getGetThreatQueryKey(id) } });
  return (
    <Drawer testid="drawer-threat" open={!!id} onClose={onClose} kicker={t ? `${t.code} / ${t.mitreTechnique}` : 'Threat intelligence'} title={t?.name ?? (isLoading ? <Skel className="h-6 w-48" /> : 'Threat')}>
      {isError ? <ErrorState onRetry={() => refetch()} what="threat" /> : !t ? <SkelRows n={6} /> : (
        <div className="space-y-5">
          <div className="flex flex-wrap items-center gap-3"><SevBadge severity={t.severity} /><StatusPill status={t.status} live={t.status === 'active'} /><span className="font-mono text-[11px] text-muted-foreground">confidence {t.confidence}%</span></div>
          <div className="rounded border border-primary/25 bg-primary/[0.04] p-3">
            <div className="label-xs mb-1">Indicator / {t.indicatorType}</div>
            <div className="break-all font-mono text-sm text-primary">{t.indicator}</div>
          </div>
          <div className="grid grid-cols-2 gap-4">
            <Field label="Category">{t.category}</Field>
            <Field label="Origin">{t.originCountry}</Field>
            <Field label="Hits" mono>{t.hitsCount.toLocaleString()}</Field>
            <Field label="MITRE" mono>{t.mitreTechnique}</Field>
            <Field label="First seen" mono>{ago(t.firstSeen)}</Field>
            <Field label="Last seen" mono>{ago(t.lastSeen)}</Field>
          </div>
          <div><div className="label-xs mb-1">Assessment</div><p className="text-[13px] leading-relaxed text-foreground/85">{t.description}</p></div>
          <div><div className="label-xs mb-1">Recommended mitigation</div><p className="rounded border-l-2 border-med bg-med/5 px-3 py-2 text-[13px] leading-relaxed">{t.recommendedMitigation}</p></div>
          {t.status !== 'mitigated' ? (
            <Btn testid="button-mitigate-detail" variant="danger" className="w-full py-2.5" disabled={pending} onClick={() => onMitigate(t.id)}><ShieldBan className="h-3.5 w-3.5" /> Mitigate and block indicator</Btn>
          ) : <div className="flex items-center justify-center gap-2 rounded border border-ok/40 bg-ok/10 py-2.5 font-mono text-xs uppercase text-ok"><ShieldCheck className="h-4 w-4" /> Indicator blocked at perimeter</div>}
        </div>
      )}
    </Drawer>
  );
}

/* ---------------- ALERTS ---------------- */
function AlertsView() {
  const qc = useQueryClient();
  const { get, set } = useParamsState();
  const severity = get('severity');
  const status = get('status');
  const [q, setQ] = useState('');
  const dq = useDebounced(q);
  const params: ListAlertsParams = { ...(severity ? { severity: severity as ListAlertsSeverity } : {}), ...(status ? { status: status as ListAlertsStatus } : {}), ...(dq ? { search: dq } : {}) };
  const { data, isLoading, isError, refetch } = useListAlerts(params, { query: { queryKey: getListAlertsQueryKey(params) } });
  const ack = useAcknowledgeAlert();
  const selected = Number(get('alert')) || 0;
  const doAck = (id: number) => ack.mutate({ id }, { onSuccess: () => qc.invalidateQueries() });

  return (
    <>
      <Panel bodyClass="p-0">
        <div className="flex flex-wrap items-center gap-2 border-b border-border p-3">
          <div className="flex min-w-[200px] flex-1 items-center gap-2 rounded border border-input bg-background/60 px-2.5 py-1.5 focus-within:border-primary/60">
            <Search className="h-3.5 w-3.5 text-muted-foreground" />
            <input data-testid="input-alert-search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Title, source IP, asset..." className="w-full bg-transparent text-[13px] outline-none" />
          </div>
          <Seg testid="seg-alert-severity" value={severity} options={SEV_OPTS} onChange={(v) => set({ severity: v || null })} />
          <Seg testid="seg-alert-status" value={status} options={[{ value: '', label: 'All' }, { value: 'open', label: 'Open' }, { value: 'acknowledged', label: 'Ack' }, { value: 'resolved', label: 'Resolved' }]} onChange={(v) => set({ status: v || null })} />
        </div>
        {isError ? <ErrorState onRetry={() => refetch()} what="alerts" /> : isLoading ? <div className="p-3"><SkelRows n={8} /></div> : (data?.length ?? 0) === 0 ? (
          <Empty icon={<BellOff className="h-5 w-5" />} title="Queue is clear" hint="No alerts match the current filter set." action={<Btn testid="button-clear-alert-filters" onClick={() => { setQ(''); set({ severity: null, status: null }); }}>Reset filters</Btn>} />
        ) : (
          <div className="divide-y divide-border/60">
            <div className="hidden grid-cols-[96px_1fr_150px_120px_110px_170px] gap-3 px-3.5 py-2 lg:grid">
              {['Severity', 'Alert', 'Source', 'Status', 'Raised', ''].map((h) => <span key={h} className="label-xs">{h}</span>)}
            </div>
            {data?.map((a, i) => (
              <div key={a.id} data-testid={`row-alert-${a.id}`} onClick={() => set({ alert: String(a.id) })} className="rise grid cursor-pointer grid-cols-[1fr_auto] items-center gap-3 px-3.5 py-2.5 transition-colors hover:bg-accent/40 lg:grid-cols-[96px_1fr_150px_120px_110px_170px]" style={{ animationDelay: `${i * 15}ms` }}>
                <span className="hidden lg:block"><SevBadge severity={a.severity} /></span>
                <div className="min-w-0">
                  <div className="flex items-center gap-2 truncate text-[13px] font-medium"><span className="lg:hidden"><SevBadge severity={a.severity} /></span>{a.title}</div>
                  <div className="truncate font-mono text-[10px] text-muted-foreground">{a.code} / {a.category} / {a.mitreTactic}</div>
                </div>
                <div className="hidden min-w-0 lg:block"><div className="truncate font-mono text-[11.5px]">{a.sourceIp}</div><div className="truncate font-mono text-[10px] text-muted-foreground">{a.protocol} -&gt; {a.targetAsset}</div></div>
                <span className="hidden lg:block"><StatusPill status={a.status} live={a.status === 'open'} /></span>
                <span className="hidden font-mono text-[11px] text-muted-foreground lg:block">{ago(a.createdAt)}</span>
                <div className="flex justify-end gap-1.5" onClick={(e) => e.stopPropagation()}>
                  <Btn testid={`button-inspect-${a.id}`} onClick={() => set({ alert: String(a.id) })}><Eye className="h-3 w-3" /></Btn>
                  {a.status === 'open' && <Btn testid={`button-ack-${a.id}`} variant="warn" disabled={ack.isPending && ack.variables?.id === a.id} onClick={() => doAck(a.id)}>Ack</Btn>}
                  {a.status !== 'resolved' && <Btn testid={`button-resolve-${a.id}`} onClick={() => set({ alert: String(a.id), resolve: '1' })}><CheckCheck className="h-3 w-3" /> Resolve</Btn>}
                </div>
              </div>
            ))}
          </div>
        )}
      </Panel>
      <AlertDrawer id={selected} startResolve={get('resolve') === '1'} onClose={() => set({ alert: null, resolve: null })} onAck={doAck} ackPending={ack.isPending} />
    </>
  );
}

function AlertDrawer({ id, startResolve, onClose, onAck, ackPending }: { id: number; startResolve: boolean; onClose: () => void; onAck: (id: number) => void; ackPending: boolean }) {
  const qc = useQueryClient();
  const { data: a, isError, refetch } = useGetAlert(id, { query: { enabled: !!id, queryKey: getGetAlertQueryKey(id) } });
  const resolve = useResolveAlert();
  const [note, setNote] = useState('');
  const [resolving, setResolving] = useState(startResolve);
  useEffect(() => { setResolving(startResolve); setNote(''); }, [id, startResolve]);

  return (
    <Drawer testid="drawer-alert" open={!!id} onClose={onClose} kicker={a ? `${a.code} / ${a.mitreTactic}` : 'Alert'} title={a?.title ?? <Skel className="h-6 w-56" />}>
      {isError ? <ErrorState onRetry={() => refetch()} what="alert" /> : !a ? <SkelRows n={6} /> : (
        <div className="space-y-5">
          <div className="flex flex-wrap items-center gap-3"><SevBadge severity={a.severity} /><StatusPill status={a.status} live={a.status === 'open'} /><span className="font-mono text-[11px] text-muted-foreground">{ago(a.createdAt)}</span></div>
          <div className="grid grid-cols-2 gap-4">
            <Field label="Source IP" mono>{a.sourceIp}</Field>
            <Field label="Target asset" mono>{a.targetAsset}</Field>
            <Field label="Protocol" mono>{a.protocol}</Field>
            <Field label="Category">{a.category}</Field>
            <Field label="Acknowledged" mono>{ago(a.acknowledgedAt)}</Field>
            <Field label="Resolved" mono>{ago(a.resolvedAt)}</Field>
          </div>
          <p className="text-[13px] leading-relaxed text-foreground/85">{a.description}</p>
          <div>
            <div className="label-xs mb-1">Raw payload</div>
            <pre data-testid="text-raw-payload" className="max-h-64 overflow-auto rounded border border-border bg-background p-3 font-mono text-[11.5px] leading-relaxed text-primary/85">{a.rawPayload}</pre>
          </div>
          {a.resolutionNote && <div><div className="label-xs mb-1">Resolution note</div><p className="rounded border-l-2 border-ok bg-ok/5 px-3 py-2 text-[13px]">{a.resolutionNote}</p></div>}
          {a.status !== 'resolved' && (
            resolving ? (
              <div className="space-y-2 rounded border border-primary/30 p-3">
                <div className="label-xs">Resolution note (optional)</div>
                <textarea data-testid="input-resolution-note" value={note} onChange={(e) => setNote(e.target.value)} rows={3} placeholder="False positive from scheduled scanner; rule tuned." className="w-full resize-none rounded border border-input bg-background/60 p-2 text-[13px] outline-none focus:border-primary/60" />
                <div className="flex justify-end gap-2">
                  <Btn testid="button-cancel-resolve" onClick={() => setResolving(false)}>Cancel</Btn>
                  <Btn testid="button-confirm-resolve" variant="primary" disabled={resolve.isPending} onClick={() => resolve.mutate({ id: a.id, data: note.trim() ? { note: note.trim() } : {} }, { onSuccess: () => { setResolving(false); qc.invalidateQueries(); } })}>Confirm resolve</Btn>
                </div>
              </div>
            ) : (
              <div className="flex gap-2">
                {a.status === 'open' && <Btn testid="button-ack-detail" variant="warn" className="flex-1 py-2.5" disabled={ackPending} onClick={() => onAck(a.id)}>Acknowledge</Btn>}
                <Btn testid="button-resolve-detail" variant="primary" className="flex-1 py-2.5" onClick={() => setResolving(true)}><CheckCheck className="h-3.5 w-3.5" /> Resolve</Btn>
              </div>
            )
          )}
        </div>
      )}
    </Drawer>
  );
}
