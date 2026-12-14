import { type ReactNode } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { formatDistanceToNowStrict } from 'date-fns';
import { AlertTriangle, RotateCw } from 'lucide-react';
import { cn } from '@/lib/utils';

export const SEV_ORDER = ['critical', 'high', 'medium', 'low'] as const;

export const sevVar: Record<string, string> = {
  critical: '--crit',
  high: '--high',
  medium: '--med',
  low: '--low',
  info: '--primary',
};

export function sevColor(s: string, alpha = 1) {
  return `hsl(var(${sevVar[s] ?? '--muted-foreground'}) / ${alpha})`;
}

export function ago(ts?: string | null) {
  if (!ts) return '--';
  try {
    return formatDistanceToNowStrict(new Date(ts), { addSuffix: true });
  } catch {
    return '--';
  }
}

export function clock(ts?: string | null) {
  if (!ts) return '--';
  const d = new Date(ts);
  return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false });
}

export function SevBadge({ severity, className }: { severity: string; className?: string }) {
  return (
    <span
      data-testid={`badge-severity-${severity}`}
      className={cn('inline-flex items-center gap-1.5 rounded-[3px] px-1.5 py-0.5 font-mono text-[10px] font-semibold uppercase tracking-wider', className)}
      style={{ color: sevColor(severity), background: sevColor(severity, 0.12), boxShadow: `inset 0 0 0 1px ${sevColor(severity, 0.3)}` }}
    >
      <span className="h-1.5 w-1.5 rounded-full" style={{ background: sevColor(severity) }} />
      {severity}
    </span>
  );
}

const statusTone: Record<string, string> = {
  open: '--crit', active: '--crit', under_attack: '--crit', engaged: '--high',
  acknowledged: '--med', investigating: '--med', monitoring: '--med', degraded: '--med', pending: '--med',
  resolved: '--ok', mitigated: '--ok', contained: '--ok', healthy: '--ok', approved: '--ok',
  isolated: '--chart-4', standby: '--muted-foreground', rejected: '--muted-foreground',
};

export function StatusPill({ status, live }: { status: string; live?: boolean }) {
  const v = statusTone[status] ?? '--muted-foreground';
  return (
    <span data-testid={`status-${status}`} className="inline-flex items-center gap-1.5 font-mono text-[10px] uppercase tracking-wider" style={{ color: `hsl(var(${v}))` }}>
      <span className={cn('pulse-dot', !live && 'paused')} style={{ width: 6, height: 6 }} />
      {status.replace('_', ' ')}
    </span>
  );
}

export function Panel({ title, right, children, className, bodyClass }: { title?: ReactNode; right?: ReactNode; children: ReactNode; className?: string; bodyClass?: string }) {
  return (
    <section className={cn('panel panel-corner flex flex-col', className)}>
      {title && (
        <header className="flex items-center justify-between gap-2 border-b border-border/70 px-3.5 py-2.5">
          <h3 className="label-xs !text-foreground/80">{title}</h3>
          {right}
        </header>
      )}
      <div className={cn('flex-1', bodyClass ?? 'p-3.5')}>{children}</div>
    </section>
  );
}

export function Skel({ className }: { className?: string }) {
  return <div className={cn('relative overflow-hidden rounded-[3px] bg-muted/70', className)}><div className="scanline absolute inset-y-0 w-1/4 bg-gradient-to-r from-transparent via-primary/10 to-transparent" /></div>;
}

export function SkelRows({ n = 6, h = 'h-10' }: { n?: number; h?: string }) {
  return <div className="space-y-2">{Array.from({ length: n }).map((_, i) => <Skel key={i} className={h} />)}</div>;
}

export function Empty({ icon, title, hint, action }: { icon: ReactNode; title: string; hint?: string; action?: ReactNode }) {
  return (
    <div className="flex flex-col items-center justify-center gap-3 px-6 py-12 text-center" data-testid="state-empty">
      <div className="relative grid h-14 w-14 place-items-center rounded-full border border-dashed border-primary/30 text-primary/70">{icon}</div>
      <div>
        <p className="font-display text-sm font-semibold tracking-wide text-foreground">{title}</p>
        {hint && <p className="mt-1 max-w-xs text-xs text-muted-foreground">{hint}</p>}
      </div>
      {action}
    </div>
  );
}

export function ErrorState({ onRetry, what = 'data' }: { onRetry: () => void; what?: string }) {
  return (
    <div className="flex flex-col items-center gap-3 py-10 text-center" data-testid="state-error">
      <AlertTriangle className="h-6 w-6 text-crit" />
      <p className="text-sm">Lost the feed for {what}.</p>
      <button data-testid="button-retry" onClick={onRetry} className="inline-flex items-center gap-1.5 rounded border border-border px-3 py-1.5 font-mono text-xs uppercase tracking-wider text-primary hover:border-primary/60">
        <RotateCw className="h-3.5 w-3.5" /> Retry
      </button>
    </div>
  );
}

export function Seg<T extends string>({ value, options, onChange, testid }: { value: T; options: { value: T; label: string }[]; onChange: (v: T) => void; testid: string }) {
  return (
    <div className="inline-flex rounded border border-border bg-background/60 p-0.5" data-testid={testid}>
      {options.map((o) => (
        <button
          key={o.value}
          data-testid={`${testid}-${o.value || 'all'}`}
          onClick={() => onChange(o.value)}
          className={cn('rounded-[3px] px-2.5 py-1 font-mono text-[10.5px] uppercase tracking-wider transition-colors', value === o.value ? 'bg-primary/15 text-primary shadow-[inset_0_0_0_1px_hsl(var(--primary)/0.4)]' : 'text-muted-foreground hover:text-foreground')}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

export function useInvalidateAll() {
  const qc = useQueryClient();
  return () => qc.invalidateQueries();
}

export function Btn({ children, onClick, variant = 'ghost', disabled, testid, className, type = 'button' }: { children: ReactNode; onClick?: () => void; variant?: 'primary' | 'ghost' | 'danger' | 'warn'; disabled?: boolean; testid: string; className?: string; type?: 'button' | 'submit' }) {
  const styles = {
    primary: 'bg-primary text-primary-foreground hover:brightness-110 border-primary',
    ghost: 'border-border text-foreground/85 hover:border-primary/50 hover:text-primary bg-background/40',
    danger: 'border-crit/50 text-crit bg-crit/10 hover:bg-crit/20',
    warn: 'border-med/50 text-med bg-med/10 hover:bg-med/20',
  }[variant];
  return (
    <button type={type} data-testid={testid} disabled={disabled} onClick={onClick} className={cn('inline-flex items-center justify-center gap-1.5 rounded border px-3 py-1.5 font-mono text-[11px] font-medium uppercase tracking-wider transition-all active:scale-[0.97] disabled:pointer-events-none disabled:opacity-40', styles, className)}>
      {children}
    </button>
  );
}
