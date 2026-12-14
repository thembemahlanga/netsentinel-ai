import { useEffect, type ReactNode } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { X } from 'lucide-react';

export function Drawer({ open, onClose, title, kicker, children, testid }: { open: boolean; onClose: () => void; title: ReactNode; kicker?: ReactNode; children: ReactNode; testid: string }) {
  useEffect(() => {
    if (!open) return;
    const k = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    document.addEventListener('keydown', k);
    return () => document.removeEventListener('keydown', k);
  }, [open, onClose]);
  return (
    <AnimatePresence>
      {open && (
        <>
          <motion.div className="fixed inset-0 z-40 bg-background/60 backdrop-blur-[2px]" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={onClose} />
          <motion.div data-testid={testid} className="fixed inset-y-0 right-0 z-50 flex w-full flex-col border-l border-primary/25 bg-card sm:w-[560px]" initial={{ x: 580 }} animate={{ x: 0 }} exit={{ x: 580 }} transition={{ type: 'tween', duration: 0.22, ease: [0.2, 0.8, 0.2, 1] }}>
            <div className="flex items-start justify-between gap-3 border-b border-border px-5 py-4">
              <div className="min-w-0">
                {kicker && <div className="label-xs mb-1">{kicker}</div>}
                <div className="font-display text-lg font-semibold leading-tight">{title}</div>
              </div>
              <button data-testid={`${testid}-close`} onClick={onClose} className="rounded p-1 text-muted-foreground hover:bg-accent hover:text-foreground"><X className="h-4 w-4" /></button>
            </div>
            <div className="min-h-0 flex-1 overflow-y-auto px-5 py-4">{children}</div>
          </motion.div>
        </>
      )}
    </AnimatePresence>
  );
}

export function Field({ label, children, mono }: { label: string; children: ReactNode; mono?: boolean }) {
  return (
    <div className="min-w-0">
      <div className="label-xs mb-0.5">{label}</div>
      <div className={mono ? 'truncate font-mono text-[12.5px]' : 'text-[13px]'}>{children}</div>
    </div>
  );
}
