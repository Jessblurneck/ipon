import { useEffect, useRef, useState } from 'react';
import { useApp, pushChat, resolveChat, clearChat, addTx, getState, maskChatAmounts } from '../lib/store';
import { blankAmount, reply, starters } from '../lib/coach';
import { celebrate, confirmDialog } from '../lib/ui';
import { txFeedback } from '../lib/feedback';
import { money } from '../lib/format';
import { Icon } from '../components/Icon';
import { Rich, cx, tap } from '../components/ui';
import { activeGoals, goalStats, isBroken, isSealed } from '../lib/calc';
import { t } from '../lib/i18n';
import type { ChatMsg } from '../lib/types';
import { Hachi, HachiBadge, type HachiMood } from '../components/Hachi';
import { EmojiText } from '../components/EmojiIcon';
import { playSound } from '../lib/fx';


export function Coach() {
  const s = useApp();
  const [input, setInput] = useState('');
  const [typing, setTyping] = useState(false);
  // Hachi's face in the header follows his last reply (a calm face for crisis replies, never a playful one)
  const [face, setFace] = useState<HachiMood>('wave');
  const endRef = useRef<HTMLDivElement>(null);
  const first = s.name.split(' ')[0] || t('coach.friend');

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [s.chat.length, typing]);

  const send = (text: string) => {
    const q = text.trim();
    if (!q || typing) return;
    tap();
    // the send pop starts the audio from this tap, so the reply chime can follow without one
    playSound('sent', getState().settings.sound);
    setInput('');
    pushChat({ role: 'user', text: q });
    setTyping(true);
    const delay = 450 + Math.min(900, q.length * 12);
    setTimeout(() => {
      const r = reply(q, getState());
      pushChat({ role: 'hachi', text: r.text, action: r.action, chips: r.chips });
      setTyping(false);
      setFace(r.sound === 'none' ? 'wave' : r.sound === 'error' ? 'worried' : r.action ? 'curious' : 'wave');
      if (r.sound !== 'none') playSound(r.sound ?? 'reply', getState().settings.sound);
    }, delay);
  };

  const confirmAction = (m: ChatMsg) => {
    if (!m.action) return;
    const action = m.action;
    const r = addTx({ goalId: action.goalId, amount: action.amount, type: action.kind, note: t('coach.note') });
    if (!r) {
      // nothing was logged: the card says so instead of "Logged", and Hachi says why
      resolveChat(m.id, 'cancelled');
      const g = getState().goals.find((x) => x.id === action.goalId);
      const named = g ? `${g.emoji} **${g.name}**` : '';
      const why = !g
        ? t('coach.notSavedGone')
        : action.kind === 'withdraw' && isSealed(g)
          ? t('alk.coachNoOut', { goal: named })
          : action.kind === 'deposit' && isBroken(g)
            ? t('alk.coachBroken', { goal: named })
            : action.kind === 'withdraw' && goalStats(g, getState().txs).saved <= 0
              ? t('coach.empty', { goal: named })
              : t('coach.notSavedFull');
      setFace('worried');
      setTimeout(() => pushChat({ role: 'hachi', text: why }), 300);
      return;
    }
    resolveChat(m.id, 'done');
    celebrate({ amount: r.tx.amount, kind: r.tx.type, goal: r.goal, beforePct: r.beforePct, afterPct: r.afterPct, milestone: r.milestone, completed: r.completed, message: txFeedback(r, getState()) });
    setFace(r.tx.type === 'deposit' ? (r.completed || r.milestone ? 'star' : 'cheer') : 'determined');
    if (r.sealed) {
      // a drop into a sealed alkansya: the amount was only visible while typing, so blank it through
      // the whole exchange, back to the previous action ("save 500", "which goal for ₱500?", the
      // chip; at most a few messages), and Hachi's answer never repeats it
      const chat = getState().chat;
      const at = chat.findIndex((x) => x.id === m.id);
      const ids = [m.id];
      for (let i = at - 1; i >= 0 && i >= at - 8 && !chat[i].action; i--) ids.push(chat[i].id);
      maskChatAmounts(ids, (text) => blankAmount(text, action.amount));
      setTimeout(() => pushChat({ role: 'hachi', text: t('alk.coachDone', { n: r.drops, goal: `${r.goal.emoji} ${r.goal.name}` }) }), 300);
    } else setTimeout(() => pushChat({ role: 'hachi', text: t(r.tx.type === 'deposit' ? 'coach.doneIn' : 'coach.doneOut', { amount: money(r.tx.amount), goal: `${r.goal.emoji} ${r.goal.name}` }) }), 300);
  };

  const lastHachi = [...s.chat].reverse().find((m) => m.role === 'hachi');
  const chips = s.chat.length ? lastHachi?.chips : starters(activeGoals(s));

  return (
    <div className="absolute inset-0 flex flex-col">
      <header className="pt-safe z-10 bg-background px-5 pb-3">
        <div className="flex items-center gap-3 pt-2">
          <div className="hachi-avatar relative grid h-[52px] w-[52px] shrink-0 place-items-center overflow-hidden rounded-full bg-honey-tint">
            <HachiBadge mood={typing ? 'think' : face} size={40} className="mt-1" />
          </div>
          <div className="flex min-w-0 flex-1 flex-col gap-0.5">
            <div className="flex items-center gap-2">
              <h1 className="text-[20px] leading-6">Hachi</h1>
              <span className="rounded-[6px] px-1.5 py-px text-[11px] leading-[14px] font-bold shadow-[inset_0_0_0_1px_var(--input)]">{t('coach.badge')}</span>
            </div>
            <p className="truncate text-[13px] text-muted-foreground" aria-live="polite">
              {typing ? t('coach.typing') : t('coach.sub')}
            </p>
          </div>
          {s.chat.length > 0 && (
            <button
              onClick={async () => {
                tap();
                if (await confirmDialog({ title: t('coach.clearTitle'), confirm: t('coach.clear') })) {
                  clearChat();
                  setFace('wave');
                }
              }}
              className="press -mr-1 flex h-11 items-center px-1 text-[13px] font-semibold text-muted-foreground hover:text-foreground"
            >
              {t('coach.clear')}
            </button>
          )}
        </div>
      </header>

      <div className="no-scrollbar scroll-contain flex-1 overflow-y-auto px-5 pt-3 pb-4" role="log" aria-label={t('coach.thread')}>
        {/* always first in the thread, and kept when the chat is cleared */}
        <div className="mx-auto mb-3 flex max-w-[320px] gap-2 rounded-[14px] bg-muted px-3 py-2.5 text-[12px] leading-4 text-muted-foreground">
          <Icon name="info" size={16} className="shrink-0" />
          <p>{t('coach.notice')}</p>
        </div>
        {!s.chat.length && (
          <div className="card mb-3 flex flex-col items-center px-5 pt-5 pb-6 text-center">
            <Hachi mood="wave" size={120} animate className="relative" />
            <h2 className="relative mt-3 text-[20px] leading-[26px]">{t('coach.welcome', { name: first })}</h2>
            <p className="relative mt-1.5 text-[15px] leading-[22px] text-muted-foreground">{t('coach.welcomeBody')}</p>
          </div>
        )}
        <div className="flex flex-col gap-3">
          {s.chat.map((m) => (
            <Bubble key={m.id} m={m} onConfirm={() => confirmAction(m)} onCancel={() => resolveChat(m.id, 'cancelled')} goalName={(id) => s.goals.find((g) => g.id === id)} />
          ))}
          {typing && (
            <div className="flex gap-1 self-start rounded-[20px] rounded-bl-[6px] border border-border bg-card px-4 py-4" aria-hidden="true">
              <span className="typing-dot h-1.5 w-1.5 rounded-full bg-muted-foreground" />
              <span className="typing-dot h-1.5 w-1.5 rounded-full bg-muted-foreground" />
              <span className="typing-dot h-1.5 w-1.5 rounded-full bg-muted-foreground" />
            </div>
          )}
        </div>
        <div ref={endRef} />
      </div>

      <div className="flex flex-col gap-2.5 bg-background px-5 pt-2 pb-[calc(var(--tb-bottom)+70px)]">
        {chips && chips.length > 0 && !typing && (
          <div className="no-scrollbar -mx-5 flex gap-2 overflow-x-auto px-5">
            {chips.map((c) => (
              <button key={c} onClick={() => send(c)} className="press pill border-input px-3.5 text-[13px] hover:bg-muted">
                {c}
              </button>
            ))}
          </div>
        )}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            send(input);
          }}
          className="flex items-center gap-2"
        >
          <label htmlFor="coach-input" className="sr-only">
            {t('coach.placeholder')}
          </label>
          <input
            id="coach-input"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder={t('coach.placeholder')}
            className="h-12 min-w-0 flex-1 rounded-full border border-input bg-card px-[18px] text-[15px] outline-none placeholder:text-muted-foreground focus:border-foreground focus-visible:outline-none"
            enterKeyHint="send"
          />
          <button type="submit" aria-label={t('coach.send')} disabled={!input.trim() || typing} className="press icon-btn-ink disabled:opacity-45">
            <Icon name="arrowUp" size={18} />
          </button>
        </form>
      </div>
    </div>
  );
}

function Bubble({ m, onConfirm, onCancel, goalName }: { m: ChatMsg; onConfirm: () => void; onCancel: () => void; goalName: (id: string) => { emoji: string; name: string } | undefined }) {
  if (m.role === 'user')
    return (
      <div className="max-w-[80%] self-end rounded-[20px] rounded-br-[6px] bg-primary px-4 py-3 text-[15px] leading-[22px] text-primary-foreground">
        <EmojiText text={m.text} />
      </div>
    );
  const g = m.action ? goalName(m.action.goalId) : undefined;
  return (
    <div className="max-w-[86%] self-start rounded-[20px] rounded-bl-[6px] border border-border bg-card px-4 py-3 text-[15px] leading-[22px]">
      <Rich text={m.text} />
      {m.action && g && (
        <div className="mt-3">
          {m.resolved ? (
            <p className={cx('text-[13px] font-semibold', m.resolved === 'done' ? 'text-foreground' : 'text-muted-foreground')}>{t(m.resolved === 'done' ? 'coach.logged' : 'coach.cancelled')}</p>
          ) : (
            <div className="flex gap-2">
              <button onClick={onCancel} className="press h-11 flex-1 rounded-full border border-input bg-card text-[14px] btn-label hover:bg-muted">
                {t('common.cancel')}
              </button>
              <button onClick={onConfirm} className={cx('press h-11 flex-[1.4] rounded-full text-[14px] btn-label', m.action.kind === 'deposit' ? 'bg-primary text-primary-foreground' : 'bg-destructive text-white')}>
                {t(m.action.kind === 'deposit' ? 'common.save' : 'common.withdraw')} {money(m.action.amount)} <EmojiText text={g.emoji} />
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
