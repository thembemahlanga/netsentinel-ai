import { useEffect, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import {
  useListIncidents,
  getListIncidentsQueryKey,
  useGetIncident,
  getGetIncidentQueryKey,
  useDecidePlaybookAction,
} from '@workspace/api-client-react';
import type { ListIncidentsParams, ListIncidentsStatus, PlaybookAction } from '@workspace/api-client-react';
import { Check, FileSearch, Search, Sparkles, Terminal, X } from 'lucide-react';
import { cn } from '@/lib/utils';
import { PageHeader } from '@/components/shell';
import { useParamsState } from '@/lib/params';
import { ago, Btn, Empty, ErrorState, Panel, Seg, sevColor, SevBadge, Skel, SkelRows, StatusPill } from '@/lib/ui';

const riskVar: Record<string, string> = { low: '--ok', medium: '--med', high: '--crit' };

export default function Playbooks() {
  const { get, set } = useParamsState();
  const status = get('status');
  const [q, setQ] = useState('');
  const [dq, setDq] = useState('');
  useEffect(() => { const t = setTimeout(() => setDq(q), 250); return () => clearTimeout(t); }, [q]);
  const params: ListIncidentsParams = { ...(status ? { status: status as ListIncidentsStatus } : {}), ...(dq ? { search: dq } : {}) };
  const { data, isLoading, isError, refetch } = useListIncidents(params, { query: { queryKey: getListIncidentsQueryKey(params) } });
  const selected = Number(get('id')) || data?.[0]?.id || 0;

  return (
    <div>
      <PageHeader kicker="AI-guided response" title="Incident Playbooks" />
      <div className="grid gap-3 lg:grid-cols-[340px_1fr]">
        <Panel bodyClass="p-0" className={cn(get('id') && 'hidden lg:flex')}>
          <div className="space-y-2 border-b border-border p-3">
            <div className="flex items-center gap-2 rounded border border-input bg-background/60 px-2.5 py-1.5 focus-within:border-primary/60">
              <Search className="h-3.5 w-3.5 text-muted-foreground" />
              <input data-testid="input-incident-search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search incidents" className="w-full bg-transparent text-[13px] outline-none" />
            </div>
            <Seg testid="seg-incident-status" value={status} options={[{ value: '', label: 'All' }, { value: 'open', label: 'Open' }, { value: 'investigating', label: 'Inv' }, { value: 'contained', label: 'Cont' }, { value: 'resolved', label: 'Res' }]} onChange={(v) => set({ status: v || null })} />
          </div>
          {isError ? <ErrorState onRetry={() => refetch()} what="incidents" /> : isLoading ? <div className="p-3"><SkelRows n={6} h="h-16" /></div> : (data?.length ?? 0) === 0 ? (
            <Empty icon={<FileSearch className="h-5 w-5" />} title="No incidents" hint="Nothing matches. Clear filters to see all cases." action={<Btn testid="button-clear-incident-filters" onClick={() => { setQ(''); set({ status: null }); }}>Clear</Btn>} />
          ) : (
            <div className="max-h-[calc(100dvh-240px)] divide-y divide-border/60 overflow-y-auto">
              {data?.map((inc) => (
                <button key={inc.id} data-testid={`row-incident-${inc.id}`} onClick={() => set({ id: String(inc.id) })} className={cn('block w-full px-3.5 py-3 text-left transition-colors hover:bg-accent/40', selected === inc.id && 'bg-accent/70')} style={{ boxShadow: selected === inc.id ? 'inset 2px 0 0 hsl(var(--primary))' : `inset 2px 0 0 ${sevColor(inc.severity, 0.5)}` }}>
                  <div className="flex items-center justify-between gap-2"><span className="font-mono text-[10.5px] text-muted-foreground">{inc.code}</span><StatusPill status={inc.status} live={inc.status === 'open' || inc.status === 'investigating'} /></div>
                  <div className="mt-0.5 line-clamp-2 text-[13px] font-medium">{inc.title}</div>
                  <div className="mt-1.5 flex items-center gap-2 font-mono text-[10px] text-muted-foreground"><SevBadge severity={inc.severity} /><span>{inc.pendingActionsCount} pending</span><span>/ {ago(inc.updatedAt)}</span></div>
                </button>
              ))}
            </div>
          )}
        </Panel>
        <div className={cn(!get('id') && 'hidden lg:block')}>
          {selected ? <IncidentView id={selected} onBack={() => set({ id: null })} /> : !isLoading && <Panel><Empty icon={<FileSearch className="h-5 w-5" />} title="Select an incident" hint="Pick a case to review the AI analysis and response plan." /></Panel>}
        </div>
      </div>
    </div>
  );
}

function IncidentView({ id, onBack }: { id: number; onBack: () => void }) {
  const { data, isLoading, isError, refetch } = useGetIncident(id, { query: { enabled: !!id, queryKey: getGetIncidentQueryKey(id) } });
  if (isError) return <Panel><ErrorState onRetry={() => refetch()} what="incident" /></Panel>;
  if (isLoading || !data) return <div className="space-y-3"><Skel className="h-40" /><Skel className="h-28" /><Skel className="h-28" /></div>;
  const inc = data.incident;
  const decided = data.actions.filter((a) => a.status !== 'pending').length;
  const approved = data.actions.filter((a) => a.status === 'approved').length;

  return (
    <div className="space-y-3" data-testid={`detail-incident-${inc.id}`}>
      <button data-testid="button-back-incidents" onClick={onBack} className="font-mono text-[11px] uppercase tracking-wider text-primary lg:hidden">&lt; All incidents</button>
      <Panel>
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2"><span className="font-mono text-[11px] text-muted-foreground">{inc.code}</span><SevBadge severity={inc.severity} /><StatusPill status={inc.status} live={inc.status !== 'resolved' && inc.status !== 'contained'} /></div>
            <h2 className="mt-1 font-display text-xl font-semibold leading-tight">{inc.title}</h2>
            <div className="mt-1 font-mono text-[10.5px] text-muted-foreground">playbook: {inc.playbookName} / updated {ago(inc.updatedAt)}</div>
          </div>
          <Confidence v={inc.confidenceScore} />
        </div>
        <div className="mt-4 grid gap-4 md:grid-cols-2">
          <div className="rounded border border-primary/25 bg-primary/[0.04] p-3">
            <div className="label-xs mb-1 flex items-center gap-1.5 !text-primary"><Sparkles className="h-3 w-3" /> AI analysis</div>
            <p className="text-[13px] leading-relaxed">{inc.aiSummary}</p>
          </div>
          <div className="rounded border border-border p-3">
            <div className="label-xs mb-1">Root cause</div>
            <p className="text-[13px] leading-relaxed text-foreground/85">{inc.rootCause}</p>
          </div>
        </div>
        <div className="mt-4">
          <div className="label-xs mb-1.5">Affected assets / {inc.affectedAssets.length}</div>
          <div className="flex flex-wrap gap-1.5">{inc.affectedAssets.map((a) => <span key={a} className="rounded-[3px] border border-border bg-background/60 px-2 py-0.5 font-mono text-[11px]">{a}</span>)}</div>
        </div>
        <div className="mt-4">
          <div className="mb-1 flex justify-between font-mono text-[10.5px] text-muted-foreground"><span>Containment progress</span><span data-testid="text-containment">{approved} approved / {decided} of {data.actions.length} decided</span></div>
          <div className="flex h-1.5 gap-0.5">
            {data.actions.map((a) => <div key={a.id} className="flex-1 rounded-sm transition-colors" style={{ background: a.status === 'approved' ? 'hsl(var(--ok))' : a.status === 'rejected' ? 'hsl(var(--muted-foreground) / 0.4)' : 'hsl(var(--muted))' }} />)}
          </div>
        </div>
      </Panel>

      <Panel title="Suggested response actions" right={<span className="font-mono text-[10px] text-muted-foreground">{inc.pendingActionsCount} awaiting decision</span>} bodyClass="p-3 space-y-2">
        {data.actions.length === 0 ? <Empty icon={<Terminal className="h-5 w-5" />} title="No actions proposed" /> : [...data.actions].sort((a, b) => a.stepOrder - b.stepOrder).map((a) => <ActionCard key={a.id} a={a} incidentId={inc.id} />)}
      </Panel>
    </div>
  );
}

function Confidence({ v }: { v: number }) {
  const pct = v <= 1 ? v * 100 : v;
  const c = 2 * Math.PI * 26;
  return (
    <div className="relative grid h-[68px] w-[68px] place-items-center" data-testid="text-confidence">
      <svg viewBox="0 0 64 64" className="absolute inset-0 -rotate-90">
        <circle cx="32" cy="32" r="26" fill="none" stroke="hsl(var(--muted))" strokeWidth="4" />
        <circle cx="32" cy="32" r="26" fill="none" stroke="hsl(var(--primary))" strokeWidth="4" strokeDasharray={c} strokeDashoffset={c * (1 - pct / 100)} strokeLinecap="round" />
      </svg>
      <div className="text-center leading-none"><div className="font-display text-base font-semibold">{pct.toFixed(0)}%</div><div className="mt-0.5 font-mono text-[8px] text-muted-foreground">CONF</div></div>
    </div>
  );
}

function ActionCard({ a, incidentId }: { a: PlaybookAction; incidentId: number }) {
  const qc = useQueryClient();
  const decide = useDecidePlaybookAction();
  const [note, setNote] = useState('');
  const [showNote, setShowNote] = useState(false);
  const pending = a.status === 'pending';
  const submit = (decision: 'approved' | 'rejected') =>
    decide.mutate({ id: incidentId, actionId: a.id, data: { decision, ...(note.trim() ? { note: note.trim() } : {}) } }, { onSuccess: () => { setNote(''); setShowNote(false); qc.invalidateQueries(); } });

  return (
    <div data-testid={`card-action-${a.id}`} className={cn('rounded border p-3 transition-colors', pending ? 'border-border bg-background/40' : a.status === 'approved' ? 'border-ok/30 bg-ok/[0.03]' : 'border-border/60 opacity-70')}>
      <div className="flex items-start gap-3">
        <div className={cn('grid h-6 w-6 shrink-0 place-items-center rounded font-mono text-[11px]', a.status === 'approved' ? 'bg-ok/20 text-ok' : a.status === 'rejected' ? 'bg-muted text-muted-foreground' : 'bg-primary/15 text-primary')}>
          {a.status === 'approved' ? <Check className="h-3.5 w-3.5" /> : a.status === 'rejected' ? <X className="h-3.5 w-3.5" /> : a.stepOrder}
        </div>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-[13.5px] font-medium">{a.title}</span>
            <div className="flex items-center gap-2">
              <span className="rounded-[3px] px-1.5 py-0.5 font-mono text-[9.5px] uppercase tracking-wider" style={{ color: `hsl(var(${riskVar[a.riskLevel]}))`, boxShadow: `inset 0 0 0 1px hsl(var(${riskVar[a.riskLevel]}) / 0.4)` }}>{a.riskLevel} risk</span>
              <StatusPill status={a.status} />
            </div>
          </div>
          <p className="mt-1 text-[12.5px] text-foreground/75">{a.description}</p>
          <pre className="mt-2 overflow-x-auto rounded border border-border bg-background px-2.5 py-2 font-mono text-[11px] text-primary/90"><span className="text-muted-foreground">$ </span>{a.commandPreview}</pre>
          {a.decisionNote && <p className="mt-2 font-mono text-[11px] text-muted-foreground">note: {a.decisionNote} / {ago(a.decidedAt)}</p>}
          {pending && (
            <div className="mt-2.5 space-y-2">
              {showNote && <input data-testid={`input-action-note-${a.id}`} value={note} onChange={(e) => setNote(e.target.value)} placeholder="Decision note (optional)" className="w-full rounded border border-input bg-background/60 px-2.5 py-1.5 text-[12.5px] outline-none focus:border-primary/60" />}
              <div className="flex flex-wrap gap-1.5">
                <Btn testid={`button-approve-${a.id}`} variant="primary" disabled={decide.isPending} onClick={() => submit('approved')}><Check className="h-3 w-3" /> Approve</Btn>
                <Btn testid={`button-reject-${a.id}`} variant="danger" disabled={decide.isPending} onClick={() => submit('rejected')}><X className="h-3 w-3" /> Reject</Btn>
                {!showNote && <Btn testid={`button-add-note-${a.id}`} onClick={() => setShowNote(true)}>Add note</Btn>}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
