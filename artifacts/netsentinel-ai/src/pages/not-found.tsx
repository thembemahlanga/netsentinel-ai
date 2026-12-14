import { Link } from 'wouter';

export default function NotFound() {
  return (
    <div className="grid min-h-[70dvh] place-items-center">
      <div className="text-center">
        <div className="label-xs !text-crit">Route unresolved</div>
        <div className="mt-2 font-display text-7xl font-bold tracking-wider text-primary/90">404</div>
        <p className="mx-auto mt-3 max-w-sm text-sm text-muted-foreground">This sector is not on the map. No telemetry, no decoys, no threats. Just packets dropping into nothing.</p>
        <Link href="/" data-testid="link-home" className="mt-6 inline-block rounded border border-primary/50 px-4 py-2 font-mono text-xs uppercase tracking-wider text-primary hover:bg-primary/10">Return to diagnostics</Link>
      </div>
    </div>
  );
}
