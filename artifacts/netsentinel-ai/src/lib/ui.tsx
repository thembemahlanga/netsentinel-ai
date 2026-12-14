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
  info: '--violet',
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
      className={cn(
        'inline-flex items-center gap-1.5 rounded-md px-2 py-0.5 text-[11px] font-medium capitalize',
        className,
      )}
      style={{
        color: sevColor(severity),
        background: sevColor(severity, 0.12),
        boxShadow: `inset 0 0 0 1px ${sevColor(severity, 0.28)}`,
      }}
    >
      <span className="h-1.5 w-1.5 rounded-full" style={{ background: sevColor(severity) }} />
      {severity}
    </span>
  );
}

const statusTone: Record<string, string> = {
  open: '--med',
  active: '--crit',
  under_attack: '--crit',
  engaged: '--crit',
  acknowledged: '--violet',
  investigating: '--violet',
  monitoring: '--med',
  degraded: '--med',
  pending: '--violet',
  resolved: '--ok',
  mitigated: '--ok',
  contained: '--ok',
  healthy: '--ok',
  approved: '--ok',
  isolated: '--violet',
  standby: '--muted-foreground',
  rejected: '--muted-foreground',
};

export function StatusPill({ status, live, label }: { status: string; live?: boolean; label?: string }) {
  const v = statusTone[status] ?? '--muted-foreground';
  const display = label ?? status.replace('_', ' ');
  return (
    <span
      data-testid={`status-${status}`}
      className="inline-flex items-center gap-1.5 rounded-md px-2 py-0.5 text-[11px] font-medium capitalize"
      style={{
        color: `hsl(var(${v}))`,
        background: `hsl(var(${v}) / 0.12)`,
        boxShadow: `inset 0 0 0 1px hsl(var(${v}) / 0.28)`,
      }}
    >
      {live && <span className="pulse-dot" style={{ width: 5, height: 5 }} />}
      {display}
    </span>
  );
}

export function Panel({
  title,
  right,
  children,
  className,
  bodyClass,
}: {
  title?: ReactNode;
  right?: ReactNode;
  children: ReactNode;
  className?: string;
  bodyClass?: string;
}) {
  return (
    <section className={cn('panel flex flex-col', className)}>
      {title && (
        <header className="flex items-center justify-between gap-2 border-b border-border/70 px-4 py-3">
          <h3 className="label-xs !text-foreground/80">{title}</h3>
          {right}
        </header>
      )}
      <div className={cn('flex-1', bodyClass ?? 'p-4')}>{children}</div>
    </section>
  );
}

export function Skel({ className }: { className?: string }) {
  return (
    <div className={cn('relative overflow-hidden rounded-lg bg-muted/60', className)}>
      <div className="scanline absolute inset-y-0 w-1/4 bg-gradient-to-r from-transparent via-foreground/5 to-transparent" />
    </div>
  );
}

export function SkelRows({ n = 6, h = 'h-12' }: { n?: number; h?: string }) {
  return (
    <div className="space-y-2.5">
      {Array.from({ length: n }).map((_, i) => (
        <Skel key={i} className={h} />
      ))}
    </div>
  );
}

export function Empty({
  icon,
  title,
  hint,
  action,
}: {
  icon: ReactNode;
  title: string;
  hint?: string;
  action?: ReactNode;
}) {
  return (
    <div className="flex flex-col items-center justify-center gap-3 px-6 py-12 text-center" data-testid="state-empty">
      <div className="grid h-12 w-12 place-items-center rounded-xl border border-border bg-muted/40 text-muted-foreground">
        {icon}
      </div>
      <div>
        <p className="text-sm font-semibold text-foreground">{title}</p>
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
      <p className="text-sm text-foreground">Unable to load {what}.</p>
      <button
        data-testid="button-retry"
        onClick={onRetry}
        className="inline-flex items-center gap-1.5 rounded-lg border border-border bg-card px-3.5 py-1.5 text-xs font-medium text-foreground hover:border-foreground/30"
      >
        <RotateCw className="h-3.5 w-3.5" /> Retry
      </button>
    </div>
  );
}

export function Seg<T extends string>({
  value,
  options,
  onChange,
  testid,
}: {
  value: T;
  options: { value: T; label: string }[];
  onChange: (v: T) => void;
  testid: string;
}) {
  return (
    <div className="inline-flex rounded-lg border border-border bg-background/70 p-0.5" data-testid={testid}>
      {options.map((o) => (
        <button
          key={o.value}
          data-testid={`${testid}-${o.value || 'all'}`}
          onClick={() => onChange(o.value)}
          className={cn(
            'rounded-md px-2.5 py-1 text-xs font-medium transition-colors',
            value === o.value
              ? 'bg-secondary text-foreground shadow-sm'
              : 'text-muted-foreground hover:text-foreground',
          )}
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

export function Btn({
  children,
  onClick,
  variant = 'ghost',
  disabled,
  testid,
  className,
  type = 'button',
}: {
  children: ReactNode;
  onClick?: () => void;
  variant?: 'primary' | 'ghost' | 'danger' | 'warn';
  disabled?: boolean;
  testid: string;
  className?: string;
  type?: 'button' | 'submit';
}) {
  const styles = {
    primary: 'bg-primary text-primary-foreground border-primary hover:opacity-90 font-semibold',
    ghost: 'border-border text-foreground/90 bg-card hover:bg-secondary hover:border-foreground/20',
    danger: 'border-crit/40 text-crit bg-crit/10 hover:bg-crit/20',
    warn: 'border-med/40 text-med bg-med/10 hover:bg-med/20',
  }[variant];
  return (
    <button
      type={type}
      data-testid={testid}
      disabled={disabled}
      onClick={onClick}
      className={cn(
        'inline-flex items-center justify-center gap-2 rounded-lg border px-3.5 py-2 text-xs font-medium transition-all active:scale-[0.98] disabled:pointer-events-none disabled:opacity-40',
        styles,
        className,
      )}
    >
      {children}
    </button>
  );
}
