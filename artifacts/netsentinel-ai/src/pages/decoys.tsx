import { useQueryClient } from '@tanstack/react-query';
import {
  useListDecoys,
  getListDecoysQueryKey,
  useGetDecoy,
  getGetDecoyQueryKey,
  useUpdateDecoyStatus,
  useSimulateDecoyProbe,
} from '@workspace/api-client-react';
import type { ListDecoysParams, ListDecoysStatus, DecoyStatusUpdateStatus } from '@workspace/api-client-react';
import { Crosshair, Hexagon, Lock, Power, Zap } from 'lucide-react';
import { cn } from '@/lib/utils';
import { PageHeader } from '@/components/shell';
import { Drawer, Field } from '@/components/drawer';
import { useParamsState } from '@/lib/params';
import { ago, Btn, clock, Empty, ErrorState, Panel, Seg, sevColor, SevBadge, Skel, SkelRows, StatusPill } from '@/lib/ui';

export default function Decoys() {
  const { get, set } = useParamsState();
  const status = get('status');
  const params: ListDecoysParams = status ? { status: status as ListDecoysStatus } : {};
  const { data, isLoading, isError, refetch } = useListDecoys(params, { query: { queryKey: getListDecoysQueryKey(params), refetchInterval: 10000 } });
  const selected = Number(get('id')) || 0;

  return (
    <div>
      <PageHeader
        kicker="Deception layer"
        title="Decoy Grid"
        right={<Seg testid="seg-decoy-status" value={status} options={[{ value: '', label: 'All' }, { value: 'active', label: 'Active' }, { value: 'engaged', label: 'Engaged' }, { value: 'isolated', label: 'Isolated' }, { value: 'standby', label: 'Standby' }]} onChange={(v) => set({ status: v || null })} />}
      />
      {isError ? <Panel><ErrorState onRetry={() => refetch()} what="decoy grid" /></Panel> : isLoading ? (
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">{Array.from({ length: 8 }).map((_, i) => <Skel key={i} className="h-44" />)}</div>
      ) : (data?.length ?? 0) === 0 ? (
        <Panel><Empty icon={<Hexagon className="h-5 w-5" />} title="No decoys in this state" hint="Switch the filter to see the rest of the grid." action={<Btn testid="button-clear-decoy-filter" onClick={() => set({ status: null })}>Show all</Btn>} /></Panel>
      ) : (
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          {data?.map((d, i) => {
            const hot = d.status === 'engaged';
            return (
              <button key={d.id} data-testid={`card-decoy-${d.id}`} onClick={() => set({ id: String(d.id) })} className={cn('panel group rise p-3.5 text-left transition-all hover:-translate-y-0.5 hover:border-primary/50', hot && 'border-high/50')} style={{ animationDelay: `${i * 30}ms` }}>
                {hot && <span className="absolute inset-x-0 top-0 h-[2px] bg-high" />}
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="truncate font-display text-[15px] font-semibold">{d.name}</div>
                    <div className="font-mono text-[10.5px] text-primary/80">{d.ipAddress}</div>
                  </div>
                  <StatusPill status={d.status} live={d.status === 'engaged' || d.status === 'active'} />
                </div>
                <div className="mt-1 font-mono text-[10px] text-muted-foreground">{d.decoyType} / seg {d.segment}</div>
                <div className="mt-4 grid grid-cols-2 gap-3">
                  <div><div className="label-xs">Interactions</div><div className="font-display text-xl tabular-nums" style={{ color: hot ? 'hsl(var(--high))' : undefined }}>{d.interactionsCount.toLocaleString()}</div></div>
                  <div><div className="label-xs">CPU</div><div className="font-display text-xl tabular-nums">{d.cpuLoad.toFixed(0)}%</div></div>
                </div>
                <div className="mt-2 h-1 overflow-hidden rounded bg-muted"><div className="h-full origin-left rounded transition-transform duration-500" style={{ transform: `scaleX(${Math.min(1, d.cpuLoad / 100)})`, background: d.cpuLoad > 75 ? 'hsl(var(--crit))' : 'hsl(var(--primary))' }} /></div>
                <div className="mt-3 flex justify-between font-mono text-[10px] text-muted-foreground"><span>last {ago(d.lastActivityAt)}</span><span>{d.uptimeHours.toFixed(0)}h up</span></div>
              </button>
            );
          })}
        </div>
      )}
      <DecoyDrawer id={selected} onClose={() => set({ id: null })} />
    </div>
  );
}

function DecoyDrawer({ id, onClose }: { id: number; onClose: () => void }) {
  const qc = useQueryClient();
  const { data, isError, refetch } = useGetDecoy(id, { query: { enabled: !!id, queryKey: getGetDecoyQueryKey(id) } });
  const update = useUpdateDecoyStatus();
  const probe = useSimulateDecoyProbe();
  const d = data?.decoy;
  const refresh = () => qc.invalidateQueries();

  const STATES: { v: DecoyStatusUpdateStatus; label: string; icon: typeof Power }[] = [
    { v: 'active', label: 'Active', icon: Power },
    { v: 'isolated', label: 'Isolate', icon: Lock },
    { v: 'standby', label: 'Standby', icon: Hexagon },
  ];

  return (
    <Drawer testid="drawer-decoy" open={!!id} onClose={onClose} kicker={d ? `${d.decoyType} / ${d.ipAddress}` : 'Decoy'} title={d?.name ?? <Skel className="h-6 w-48" />}>
      {isError ? <ErrorState onRetry={() => refetch()} what="decoy" /> : !data || !d ? <SkelRows n={6} /> : (
        <div className="space-y-5">
          <div className="flex items-center gap-3"><StatusPill status={d.status} live={d.status !== 'standby'} /><span className="font-mono text-[11px] text-muted-foreground">segment {d.segment}</span></div>
          <p className="text-[13px] leading-relaxed text-foreground/85">{d.description}</p>
          <div className="grid grid-cols-3 gap-4">
            <Field label="Interactions" mono>{d.interactionsCount.toLocaleString()}</Field>
            <Field label="CPU load" mono>{d.cpuLoad.toFixed(1)}%</Field>
            <Field label="Uptime" mono>{d.uptimeHours.toFixed(1)}h</Field>
          </div>
          <div>
            <div className="label-xs mb-1.5">Operating state</div>
            <div className="grid grid-cols-3 gap-1.5">
              {STATES.map((s) => {
                const cur = d.status === s.v;
                return (
                  <button key={s.v} data-testid={`button-decoy-status-${s.v}`} disabled={cur || update.isPending} onClick={() => update.mutate({ id: d.id, data: { status: s.v } }, { onSuccess: refresh })} className={cn('flex items-center justify-center gap-1.5 rounded border py-2 font-mono text-[11px] uppercase tracking-wider transition-colors', cur ? 'border-primary bg-primary/15 text-primary' : 'border-border text-muted-foreground hover:border-primary/40 hover:text-foreground')}>
                    <s.icon className="h-3.5 w-3.5" />{s.label}
                  </button>
                );
              })}
            </div>
          </div>
          <Btn testid="button-simulate-probe" variant="danger" className="w-full py-2.5" disabled={probe.isPending || d.status === 'isolated' || d.status === 'standby'} onClick={() => probe.mutate({ id: d.id }, { onSuccess: refresh })}>
            <Zap className={cn('h-3.5 w-3.5', probe.isPending && 'animate-pulse')} /> {probe.isPending ? 'Probing...' : 'Trigger simulated probe'}
          </Btn>
          {(d.status === 'isolated' || d.status === 'standby') && <p className="-mt-3 text-center font-mono text-[10px] text-muted-foreground">Set to active to accept probes.</p>}

          <div>
            <div className="label-xs mb-1.5 flex justify-between"><span>Triggered events</span><span>{data.events.length}</span></div>
            {data.events.length === 0 ? (
              <Empty icon={<Crosshair className="h-5 w-5" />} title="No contact yet" hint="Trigger a probe to watch an event land here." />
            ) : (
              <div className="space-y-1.5" data-testid="list-decoy-events">
                {data.events.map((e) => (
                  <div key={e.id} data-testid={`event-${e.id}`} className="rise rounded border border-border bg-background/60 p-2.5" style={{ boxShadow: `inset 2px 0 0 ${sevColor(e.severity)}` }}>
                    <div className="flex items-center justify-between gap-2">
                      <span className="truncate text-[12.5px] font-medium">{e.action}</span>
                      <SevBadge severity={e.severity} />
                    </div>
                    <div className="mt-0.5 font-mono text-[10px] text-muted-foreground">{clock(e.timestamp)} / from {e.attackerIp}</div>
                    <pre className="mt-1.5 overflow-x-auto whitespace-pre-wrap break-all font-mono text-[10.5px] text-primary/80">{e.payload}</pre>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </Drawer>
  );
}
