import { useEffect, useRef, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import {
  useListAnalystMessages,
  getListAnalystMessagesQueryKey,
  useSendAnalystMessage,
  useClearAnalystMessages,
} from '@workspace/api-client-react';
import type { AnalystMessage } from '@workspace/api-client-react';
import { Bot, CornerDownLeft, Trash2, User } from 'lucide-react';
import { cn } from '@/lib/utils';
import { clock, Skel } from '@/lib/ui';

const STARTERS = [
  'Summarize the current threat posture in three lines.',
  'Which critical alerts are still open, and what should I triage first?',
  'Are any decoys being actively engaged right now?',
  'What is pending approval in incident playbooks?',
];

export function AnalystChat({ section, compact }: { section: string; compact?: boolean }) {
  const qc = useQueryClient();
  const { data: messages, isLoading } = useListAnalystMessages();
  const send = useSendAnalystMessage();
  const clear = useClearAnalystMessages();
  const [text, setText] = useState('');
  const [pending, setPending] = useState<string | null>(null);
  const endRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages?.length, pending]);

  const submit = (msg: string) => {
    const m = msg.trim();
    if (!m || send.isPending) return;
    setPending(m);
    setText('');
    send.mutate(
      { data: { message: m, contextSection: section } },
      {
        onSettled: () => {
          setPending(null);
          qc.invalidateQueries({ queryKey: getListAnalystMessagesQueryKey() });
        },
      },
    );
  };

  const list: AnalystMessage[] = messages ?? [];

  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className="flex items-center justify-between border-b border-border px-4 py-2.5">
        <div className="flex items-center gap-2">
          <span className="pulse-dot text-primary" />
          <span className="label-xs">Context: {section}</span>
        </div>
        <button
          data-testid="button-clear-history"
          disabled={clear.isPending || list.length === 0}
          onClick={() => clear.mutate(undefined, { onSuccess: () => qc.invalidateQueries({ queryKey: getListAnalystMessagesQueryKey() }) })}
          className="inline-flex items-center gap-1 font-mono text-[10px] uppercase tracking-wider text-muted-foreground hover:text-crit disabled:opacity-30"
        >
          <Trash2 className="h-3 w-3" /> Clear history
        </button>
      </div>

      <div className="min-h-0 flex-1 space-y-4 overflow-y-auto px-4 py-4">
        {isLoading && <div className="space-y-3"><Skel className="h-14 w-3/4" /><Skel className="ml-auto h-10 w-1/2" /><Skel className="h-20 w-4/5" /></div>}
        {!isLoading && list.length === 0 && !pending && (
          <div className="rise space-y-4 pt-4">
            <div>
              <p className="font-display text-lg font-semibold text-foreground">Sentinel analyst online.</p>
              <p className="mt-1 text-sm text-muted-foreground">Ask about live telemetry, alerts, incidents, decoys or threat intel. Answers cite the entities they draw from.</p>
            </div>
            <div className={cn('grid gap-2', !compact && 'sm:grid-cols-2')}>
              {STARTERS.map((s, i) => (
                <button key={s} data-testid={`button-starter-${i}`} onClick={() => submit(s)} className="rounded border border-border bg-background/50 px-3 py-2.5 text-left text-[13px] text-foreground/85 transition-colors hover:border-primary/50 hover:text-primary">
                  {s}
                </button>
              ))}
            </div>
          </div>
        )}
        {list.map((m) => (
          <Msg key={m.id} m={m} />
        ))}
        {pending && (
          <>
            <Msg m={{ id: -1, role: 'user', content: pending, referencedEntities: [], createdAt: new Date().toISOString() }} />
            <div className="flex items-center gap-2 font-mono text-[11px] text-primary">
              <Bot className="h-3.5 w-3.5" /> correlating signals
              <span className="flex gap-0.5">{[0, 1, 2].map((i) => <span key={i} className="pulse-dot" style={{ width: 4, height: 4, animationDelay: `${i * 0.2}s` }} />)}</span>
            </div>
          </>
        )}
        {send.isError && <p className="font-mono text-xs text-crit">Analyst request failed. Try again.</p>}
        <div ref={endRef} />
      </div>

      <form
        onSubmit={(e) => {
          e.preventDefault();
          submit(text);
        }}
        className="border-t border-border p-3"
      >
        <div className="flex items-end gap-2 rounded border border-input bg-background/70 px-3 py-2 focus-within:border-primary/60">
          <textarea
            data-testid="input-analyst-message"
            value={text}
            onChange={(e) => setText(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault();
                submit(text);
              }
            }}
            rows={1}
            placeholder="Ask the analyst..."
            className="max-h-32 flex-1 resize-none bg-transparent text-sm outline-none placeholder:text-muted-foreground"
          />
          <button data-testid="button-send-message" type="submit" disabled={!text.trim() || send.isPending} className="grid h-7 w-7 place-items-center rounded bg-primary text-primary-foreground disabled:opacity-30">
            <CornerDownLeft className="h-3.5 w-3.5" />
          </button>
        </div>
      </form>
    </div>
  );
}

function Msg({ m }: { m: AnalystMessage }) {
  const isUser = m.role === 'user';
  return (
    <div className={cn('rise flex gap-2.5', isUser && 'flex-row-reverse')} data-testid={`message-${m.id}`}>
      <div className={cn('grid h-6 w-6 shrink-0 place-items-center rounded', isUser ? 'bg-secondary text-foreground/70' : 'bg-primary/15 text-primary')}>
        {isUser ? <User className="h-3.5 w-3.5" /> : <Bot className="h-3.5 w-3.5" />}
      </div>
      <div className={cn('max-w-[85%] space-y-2', isUser && 'text-right')}>
        <div className={cn('inline-block whitespace-pre-wrap rounded px-3 py-2 text-left text-[13px] leading-relaxed', isUser ? 'bg-secondary' : 'border border-primary/20 bg-primary/[0.04]')}>{m.content}</div>
        {m.referencedEntities.length > 0 && (
          <div className="flex flex-wrap gap-1">
            {m.referencedEntities.map((r) => (
              <span key={r} className="rounded-[3px] border border-primary/30 px-1.5 py-0.5 font-mono text-[10px] text-primary/90">{r}</span>
            ))}
          </div>
        )}
        <p className="font-mono text-[9.5px] text-muted-foreground">{clock(m.createdAt)}</p>
      </div>
    </div>
  );
}
