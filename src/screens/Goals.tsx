import { useEffect, useMemo, useState } from 'react';
import { useApp, deleteTx, updateGoal } from '../lib/store';
import { flowSeries, fundsOnly, goalStats, goalsOnly, isBroken, isSealed, roundUp, signed, totals, type GoalStats } from '../lib/calc';
import { money, pctLabel } from '../lib/format';
import { fmtDate, humanDays, addDays, addMonths, relDay, dayKey, monthShort } from '../lib/dates';
import { t, tn, type Key } from '../lib/i18n';
import { openSheet, confirmDialog, toast, back, push, setSavingsView, useUI, type SavingsView } from '../lib/ui';
import { Bar, Button, PageHeader, IconButton, Segmented, cx, tap } from '../components/ui';
import { GoalPhoto, GoalRow, SealedNote, TxRow, finishLabel, sealedLabel } from '../components/GoalBits';
import { AlkansyaJar } from '../components/Alkansya';
import { AlkansyaDetail } from './Alkansya';
import { DeckWalletCard, MASK, cardData } from '../components/WalletCard';
import { SwipeDeck } from '../components/SwipeDeck';
import { Sheet } from '../components/Sheet';
import { PlaceBadge, placeById, placeName, type PlaceGroup } from '../components/Place';
import { Icon, type IconName } from '../components/Icon';
import { FUND_PRESETS } from './Funds';
import '../styles/wallet.css';
import type { Goal, Tx } from '../lib/types';
import { Hachi } from '../components/Hachi';
import { EmojiIcon, EmojiText } from '../components/EmojiIcon';
import { setBalancesHidden, useBalancesHidden } from '../lib/privacy';

type Group = PlaceGroup | 'none';
const GROUPS: Group[] = ['ewallet', 'bank', 'cash', 'none'];
const groupOf = (g: Goal): Group => placeById(g.where)?.group ?? 'none';

const openPocket = (g: Goal) => {
  tap();
  push(g.kind === 'goal' ? { name: 'goal', id: g.id } : { name: 'fund', id: g.id });
};
const editPocket = (g: Goal) => openSheet(g.kind === 'goal' ? { name: 'goal', id: g.id } : { name: 'fund', id: g.id });
/** A pocket's balance as shown: "Sealed · 2 drops" for a sealed alkansya, else the amount (or the mask). */
const balanceText = (st: GoalStats, cash: (n: number) => string) => (st.sealed ? sealedLabel(st) : cash(st.saved));
/** The pocket's name and, when it has one, the provider it is kept in (for screen readers). */
const pocketLabel = (g: Goal, amount: string) => {
  const place = placeById(g.where);
  return [g.name, place && placeName(place), amount].filter(Boolean).join(', ');
};

/**
 * The split bar and legend colour for each "where it's kept" group. These sit on the charcoal total
 * card in both themes, so they are light tints chosen for a dark ground (all paired with a label).
 */
const GROUP_COLOR: Record<Group, string> = { ewallet: '#8AB4FF', bank: '#FFC42E', cash: '#7EE2A8', none: '#A1A1AA' };

/** A shorter mask for the small "this month" figure. */
const MASK_SHORT = '₱ ••••';

/**
 * Wallet tab, one family of three views (Accounts, Goals, Funds), top to bottom: the title with the
 * hide-balances eye, and the view switch; the charcoal total card (the total, this month's change and
 * where the money is kept, or for goals the progress toward their targets) on a faint honeycomb;
 * four quick actions (Add savings, Withdraw, Statistics, New pocket); then the pockets as a stacked
 * card deck (goals as a list); then, for accounts and funds, the "Add a fund" presets.
 */
export function Savings() {
  const s = useApp();
  const { savingsView: view } = useUI();
  const tot = useMemo(() => totals(s), [s]);
  const goals = useMemo(() => goalsOnly(s).map((g) => ({ g, st: goalStats(g, s.txs) })), [s]);
  const funds = useMemo(() => fundsOnly(s).map((g) => ({ g, st: goalStats(g, s.txs) })), [s]);
  // shared with Home's pocket and remembered
  const masked = useBalancesHidden();
  const [showDone, setShowDone] = useState(false);
  // the pocket deck: which card is on top, and the "see all" sheet
  const [deckIdx, setDeckIdx] = useState(0);
  const [allOpen, setAllOpen] = useState(false);
  useEffect(() => setDeckIdx(0), [view]);

  const isFunds = view === 'funds';
  const pool = view === 'goals' ? goals : view === 'funds' ? funds : [...funds, ...goals];
  const active = pool.filter((x) => !x.st.done);
  // the deck runs e-wallets, banks, cash, then pockets without a place
  const stack = GROUPS.flatMap((gr) => active.filter((x) => groupOf(x.g) === gr));
  const done = goals.filter((x) => x.st.done);
  const archived = s.goals.filter((g) => g.archived);
  const cash = (n: number) => (masked ? MASK : money(n));
  const poolTotal = view === 'all' ? tot.total : pool.reduce((a, x) => a + x.st.saved, 0);
  // sealed alkansyas are never in these sums: the card says how many it leaves out
  const sealedIn = pool.filter((x) => x.st.sealed && !x.g.archived).length;
  const counted = pool.filter((x) => !x.st.sealed);
  const split = GROUPS.map((gr) => ({ gr, sum: counted.filter((x) => groupOf(x.g) === gr).reduce((a, x) => a + Math.max(0, x.st.saved), 0), n: counted.filter((x) => groupOf(x.g) === gr).length })).filter((x) => x.n > 0);
  const splitSum = split.reduce((a, x) => a + x.sum, 0);
  const share = (n: number) => (splitSum > 0 ? pctLabel((Math.max(0, n) / splitSum) * 100) : '');
  // saved / target across open goals (each capped at its own target)
  const goalSum = useMemo(() => {
    const open = goals.filter((x) => !x.st.done);
    const target = open.reduce((a, x) => a + x.g.target, 0);
    const saved = open.reduce((a, x) => a + Math.min(x.g.target, x.st.saved), 0);
    return { saved, target, pct: target > 0 ? (saved / target) * 100 : 0 };
  }, [goals]);
  // this calendar month's net change in the pockets shown (real deposits minus withdrawals; starting
  // balances entered when a pocket was created do not count)
  const poolIds = new Set(pool.map((x) => x.g.id));
  const now = new Date();
  const monthNet = s.txs.reduce((a, tx) => {
    if (tx.initial || !poolIds.has(tx.goalId)) return a;
    const d = new Date(tx.date);
    return d.getFullYear() === now.getFullYear() && d.getMonth() === now.getMonth() ? a + signed(tx) : a;
  }, 0);

  const hasEf = funds.some((x) => x.g.kind === 'emergency');
  const unused = FUND_PRESETS.filter((p) => (p.kind === 'emergency' ? !hasEf : !s.goals.some((g) => !g.archived && g.name.toLowerCase() === t(p.name).toLowerCase())));

  if (!goals.length && !funds.length && !archived.length)
    return (
      <div className="flex flex-col items-center px-6 pt-safe pb-32 text-center">
        <Hachi mood="sleepy" size={140} className="mt-16" />
        <h2 className="mt-5 text-[20px]">{t('goals.emptyTitle')}</h2>
        <p className="mt-1.5 text-[15px] text-muted-foreground">{t('goals.emptyBody')}</p>
        <Button className="mt-6" size="lg" icon="plus" onClick={() => openSheet({ name: 'goal' })}>
          {t('goal.create')}
        </Button>
      </div>
    );

  const listTitle = t(view === 'goals' ? 'savings.goals' : isFunds ? 'savings.funds' : 'wallet.pockets');
  const createGoalRow = (
    <button
      onClick={() => {
        tap();
        openSheet({ name: 'goal' });
      }}
      className="press flex min-h-[56px] w-full items-center gap-3 px-4 text-left text-[14px] font-semibold text-muted-foreground hover:bg-muted/60 hover:text-foreground"
    >
      <span className="grid h-10 w-10 place-items-center rounded-[12px] border border-dashed border-input text-foreground">
        <Icon name="plus" size={18} />
      </span>
      {t('goal.create')}
    </button>
  );

  return (
    <div className="flex min-h-full flex-col gap-5 px-5 pt-safe pb-[calc(var(--tb-bottom)+82px)]">
      {/* ══ title with the hide-balances eye, and the view switch ══ */}
      <div className="flex flex-col gap-4">
        <header className="flex min-h-11 items-center justify-between gap-3 pt-1.5">
          <h1 className="text-[28px] leading-[34px]">{t('savings.title')}</h1>
          <button onClick={() => (tap(), setBalancesHidden(!masked))} className="press icon-btn" aria-pressed={masked} aria-label={t('wallet.hide')}>
            <Icon name={masked ? 'eyeOff' : 'eye'} size={18} />
          </button>
        </header>
        <Segmented<SavingsView>
          value={view}
          onChange={setSavingsView}
          options={[
            { value: 'all', label: t('wallet.accounts') },
            { value: 'goals', label: t('savings.goals') },
            { value: 'funds', label: t('savings.funds') },
          ]}
        />
      </div>

      {/* ══ the charcoal total card and the four quick actions ══ */}
      <div className="flex flex-col gap-4">
        <section className="wallet-total glow-hero" aria-label={view === 'goals' ? t('goals.inGoals') : t('wallet.totalSavings')}>
          <HoneycombLines />
          <span className="wallet-total-eyebrow">{view === 'goals' ? t('goals.inGoals') : tn('wallet.totalOf', pool.length)}</span>
          {view === 'goals' ? (
            <span className="relative mt-1.5 flex flex-wrap items-baseline gap-x-2">
              <TotalMoney text={cash(goalSum.saved)} />
              <span className="wallet-total-soft num text-[14px] font-semibold">{t('common.of', { amount: cash(goalSum.target) })}</span>
            </span>
          ) : (
            <TotalMoney text={cash(poolTotal)} className="mt-1.5" />
          )}
          <MonthChange net={monthNet} masked={masked} />
          <SealedNote n={sealedIn} className="wallet-total-soft relative mt-1" />

          <div className="relative mt-auto pt-4">
            {view === 'goals' ? (
              <>
                <span className="wallet-total-track block" role="img" aria-label={t('wallet.saved', { pct: pctLabel(goalSum.pct) })}>
                  <span className="block h-full rounded-full bg-honey" style={{ width: `${Math.min(100, goalSum.pct)}%` }} />
                </span>
                <span className="wallet-total-soft mt-2.5 flex justify-between gap-3 text-[12px] leading-4">
                  <span className="num">{t('wallet.saved', { pct: pctLabel(goalSum.pct) })}</span>
                  <span className="num">{t('wallet.toGo', { amount: cash(Math.max(0, goalSum.target - goalSum.saved)) })}</span>
                </span>
              </>
            ) : (
              splitSum > 0 && (
                <>
                  <span
                    className="flex h-1.5 w-full gap-[3px]"
                    role="img"
                    aria-label={t('wallet.splitLabel', { parts: split.map((x) => `${t(`wallet.group.${x.gr}` as Key)} ${cash(x.sum)}`).join(', ') })}
                  >
                    {split
                      .filter((x) => x.sum > 0)
                      .map((x) => (
                        <span key={x.gr} className="h-full min-w-[4px] rounded-full" style={{ flexGrow: x.sum / splitSum, flexBasis: 0, background: GROUP_COLOR[x.gr] }} />
                      ))}
                  </span>
                  <ul className="wallet-total-soft mt-2.5 flex flex-wrap gap-x-3.5 gap-y-1 text-[12px] leading-4" aria-hidden="true">
                    {split.map((x) => (
                      <li key={x.gr} className="flex items-center gap-1.5">
                        <span className="h-2 w-2 shrink-0 rounded-full" style={{ background: GROUP_COLOR[x.gr] }} />
                        <span className="num">
                          {t(`wallet.group.${x.gr}` as Key)} {share(x.sum)}
                        </span>
                      </li>
                    ))}
                  </ul>
                </>
              )
            )}
          </div>
        </section>

        <div role="group" aria-label={t('wallet.quickActions')} className="grid grid-cols-4 gap-2">
          <QuickAction honey icon="plus" label={t('save.title')} onClick={() => (tap('medium'), openSheet({ name: 'save' }))} />
          <QuickAction icon="upload" label={t('common.withdraw')} disabled={tot.total <= 0} onClick={() => (tap(), openSheet({ name: 'save', kind: 'withdraw' }))} />
          <QuickAction icon="chart" label={t('stats.title')} onClick={() => (tap(), push({ name: 'stats' }))} />
          <QuickAction icon="hive" badge label={t('wallet.newPocket')} onClick={() => (tap(), openSheet(isFunds ? { name: 'fund' } : { name: 'goal' }))} />
        </div>
      </div>

      {/* ══ the pockets: a stacked card deck (goals as a list) ══ */}
      {(stack.length > 0 || view !== 'funds') && (
        <section className="flex flex-col gap-2">
          <div className="flex min-h-11 items-center justify-between gap-3">
            <h2 className="section-title">
              {listTitle} <span className="num font-semibold text-muted-foreground">{view === 'goals' ? active.length : stack.length}</span>
            </h2>
            {view !== 'goals' && stack.length > 1 && (
              <button onClick={() => (tap(), setAllOpen(true))} className="press -mr-1 h-11 px-1 text-[14px] font-bold" aria-haspopup="dialog">
                {t('common.seeAll')}
              </button>
            )}
          </div>

          {view === 'goals' ? (
            <div className="list-card">
              {active.map(({ g, st }) => (
                <GoalRow key={g.id} goal={g} st={st} detail />
              ))}
              {createGoalRow}
            </div>
          ) : stack.length > 0 ? (
            <SwipeDeck
              items={stack}
              getKey={(x) => x.g.id}
              label={listTitle}
              describe={(x) => pocketLabel(x.g, balanceText(x.st, cash))}
              cardHeight={164}
              peek={12}
              stackUp
              shrink={0.07}
              dim={[1, 1]}
              dots
              className="wallet-deck"
              index={deckIdx}
              onIndexChange={setDeckIdx}
              renderCard={({ g, st }) => (
                // cards behind the top one are inert, so only the top card's tap and buttons respond
                <DeckWalletCard data={cardData(g, st)} label={pocketLabel(g, balanceText(st, cash))} masked={masked} onClick={() => openPocket(g)} onAdd={() => openSheet({ name: 'save', goalId: g.id })} onMenu={() => editPocket(g)} />
              )}
            />
          ) : (
            <div className="list-card">{createGoalRow}</div>
          )}
        </section>
      )}

      {view !== 'funds' && done.length > 0 && (
        <section className="flex flex-col gap-3">
          <button
            onClick={() => {
              tap();
              setShowDone(!showDone);
            }}
            aria-expanded={showDone}
            className="press -my-[11px] flex h-11 w-full items-center justify-between text-left"
          >
            <span className="section-title">{t('goals.completed', { n: done.length })}</span>
            <Icon name={showDone ? 'up' : 'down'} size={18} className="text-muted-foreground" />
          </button>
          {showDone && (
            <div className="list-card">
              {done.map(({ g, st }) => (
                <GoalRow key={g.id} goal={g} st={st} detail />
              ))}
            </div>
          )}
        </section>
      )}

      {view !== 'funds' && archived.length > 0 && (
        <section className="flex flex-col gap-3">
          <h2 className="section-title">{t('goals.archived')}</h2>
          <div className="list-card">
            {archived.map((g) => (
              <div key={g.id} className="flex min-h-[56px] items-center gap-3 px-4">
                <EmojiIcon emoji={g.emoji} size={18} className="shrink-0 text-muted-foreground" />
                <span className="flex-1 truncate text-[15px] font-semibold text-muted-foreground">
                  <EmojiText text={g.name} />
                </span>
                <button className="press -mr-2 h-11 px-2 text-[13px] font-semibold text-foreground" onClick={() => updateGoal(g.id, { archived: false })}>
                  {t('common.restore')}
                </button>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* ══ add a fund: a short heading, one helper line and the presets in a tidy grid ══ */}
      {view !== 'goals' && (
        <section className="card px-4 pt-4 pb-4">
          <h2 className="section-title">{t('funds.quickAdd')}</h2>
          <p className="mt-0.5 text-[13px] leading-[18px] text-muted-foreground">{t('funds.quickAddSub')}</p>
          <div className="mt-3.5 grid grid-cols-3 gap-2">
            {unused.map((p) => (
              <button
                key={p.id}
                onClick={() => {
                  tap();
                  openSheet({ name: 'fund', preset: p.id });
                }}
                className="press flex h-[72px] min-w-0 flex-col items-center justify-center gap-1.5 rounded-[16px] bg-muted px-1 text-[13px] leading-4 font-semibold hover:bg-accent"
              >
                <EmojiIcon emoji={p.emoji} size={20} />
                <span className="max-w-full truncate">{t(p.name)}</span>
              </button>
            ))}
            <button
              onClick={() => (tap(), openSheet({ name: 'fund' }))}
              className="press flex h-[72px] min-w-0 flex-col items-center justify-center gap-1.5 rounded-[16px] border border-dashed border-input px-1 text-[13px] leading-4 font-semibold text-muted-foreground hover:bg-muted hover:text-foreground"
            >
              <Icon name="plus" size={20} />
              <span className="max-w-full truncate">{t('funds.custom')}</span>
            </button>
          </div>
        </section>
      )}

      {/* ── every pocket in the deck; picking one puts it on top (outside the sections, so it
          stacks above the deck) ── */}
      <Sheet open={allOpen && view !== 'goals'} onClose={() => setAllOpen(false)} title={listTitle}>
        <div className="list-card mb-4">
          {stack.map(({ g, st }, i) => (
            <PocketRow
              key={g.id}
              g={g}
              sub={st.sealed ? undefined : share(st.saved)}
              amount={balanceText(st, cash)}
              current={i === deckIdx}
              onClick={() => {
                tap();
                setDeckIdx(i);
                setAllOpen(false);
              }}
            />
          ))}
        </div>
      </Sheet>
    </div>
  );
}

/** The total on the charcoal card: 40/800 white, with the centavos (when shown) smaller and dimmed. */
function TotalMoney({ text, className }: { text: string; className?: string }) {
  const m = /^(.*?)(\.\d{2})$/.exec(text);
  return (
    <span className={cx('num font-display relative truncate text-[40px] leading-[48px]', className)}>
      {m ? m[1] : text}
      {m && <span className="wallet-total-soft text-[24px]">{m[2]}</span>}
    </span>
  );
}

/** "+₱3,200 this month" with an arrow: green when up, soft red when down, grey when flat or hidden. */
function MonthChange({ net, masked }: { net: number; masked: boolean }) {
  const flat = Math.abs(net) < 0.005;
  const dir = masked || flat ? 'flat' : net > 0 ? 'up' : 'down';
  const amount = masked ? MASK_SHORT : flat ? money(0) : money(net, { sign: true });
  return (
    <span className="wallet-month relative mt-0.5 flex items-center gap-1 text-[13px] leading-[18px] font-semibold" data-dir={dir}>
      {dir !== 'flat' && <Icon name={dir === 'up' ? 'arrowUp' : 'arrowDown'} size={12} stroke={2.4} />}
      <span className="num">{t('wallet.thisMonth', { amount })}</span>
    </span>
  );
}

/** One quick action: a 52px disc (honey for the primary one) over a short label. */
function QuickAction({ icon, label, onClick, honey, badge, disabled }: { icon: IconName; label: string; onClick: () => void; honey?: boolean; badge?: boolean; disabled?: boolean }) {
  return (
    <button type="button" onClick={onClick} disabled={disabled} className={cx('wallet-qa press', honey && 'wallet-qa-honey')}>
      <span className="wallet-qa-disc" aria-hidden="true">
        <Icon name={icon} size={honey ? 22 : 20} stroke={honey ? 2.2 : undefined} />
        {badge && <Icon name="plus" size={10} stroke={2.4} className="wallet-qa-badge" />}
      </span>
      <span className="max-w-full truncate">{label}</span>
    </button>
  );
}

/** The faint honeycomb on the total card: thin white comb lines and two honey cells, top right. */
function HoneycombLines() {
  return (
    <svg className="wallet-comb" width="200" height="110" viewBox="0 0 200 110" aria-hidden="true">
      <polygon points="154.3,-12 173.4,-1 173.4,21 154.3,32 135.2,21 135.2,-1" fill="#FFC42E" opacity=".28" />
      <polygon points="135.3,21 154.3,32 154.3,54 135.3,65 116.2,54 116.2,32" fill="#FFC42E" opacity=".14" />
      <g fill="none" stroke="#ffffff" strokeOpacity=".14" strokeWidth="1.2" strokeLinejoin="round">
        <polygon points="40,-12 59.1,-1 59.1,21 40,32 20.9,21 20.9,-1" />
        <polygon points="78.1,-12 97.2,-1 97.2,21 78.1,32 59,21 59,-1" />
        <polygon points="116.2,-12 135.3,-1 135.3,21 116.2,32 97.1,21 97.1,-1" />
        <polygon points="154.3,-12 173.4,-1 173.4,21 154.3,32 135.2,21 135.2,-1" />
        <polygon points="59,21 78.1,32 78.1,54 59,65 40,54 40,32" />
        <polygon points="97.2,21 116.2,32 116.2,54 97.2,65 78.1,54 78.1,32" />
        <polygon points="135.3,21 154.3,32 154.3,54 135.3,65 116.2,54 116.2,32" />
        <polygon points="116.2,54 135.3,65 135.3,87 116.2,98 97.1,87 97.1,65" />
        <polygon points="154.3,54 173.4,65 173.4,87 154.3,98 135.2,87 135.2,65" />
      </g>
    </svg>
  );
}

/**
 * One pocket as a list row: the provider logo (or the pocket's icon) on a tile, the provider (or
 * pocket) name, the pocket and its type underneath, the balance with its share of the total on the
 * right, and a chevron (or a check for the current card in the deck's "all accounts" sheet).
 */
function PocketRow({ g, sub, amount, onClick, current, chevron }: { g: Goal; sub?: string; amount: string; onClick: () => void; current?: boolean; chevron?: boolean }) {
  const place = placeById(g.where);
  const kind = place ? t(`wallet.kind.${place.group}` as Key) : t(g.kind === 'goal' ? 'wallet.goalCard' : 'wallet.fundCard');
  return (
    <button onClick={onClick} aria-current={current || undefined} className={cx('press flex min-h-[68px] w-full items-center gap-3 px-4 py-3 text-left hover:bg-muted/60', current && 'bg-muted/60')}>
      {place ? (
        <PlaceBadge place={place} size={40} />
      ) : (
        <span className="chip h-10 w-10 text-foreground">
          <EmojiIcon emoji={g.emoji} size={20} />
        </span>
      )}
      <span className="min-w-0 flex-1">
        <span className="block truncate text-[15px] leading-5 font-semibold">
          <EmojiText text={place ? placeName(place) : g.name} />
        </span>
        <span className="block truncate text-[13px] leading-[18px] text-muted-foreground">
          <EmojiText text={place ? `${g.name} · ${kind}` : kind} />
        </span>
      </span>
      <span className="flex shrink-0 flex-col items-end">
        <span className="num font-display text-[15px] leading-5">{amount}</span>
        {sub && <span className="num text-[12px] leading-4 text-muted-foreground">{sub}</span>}
      </span>
      {current ? <Icon name="check" size={16} stroke={2.4} className="-mr-1 shrink-0" /> : chevron && <Icon name="right" size={16} className="-mr-1 shrink-0 text-muted-foreground" />}
    </button>
  );
}

/** Transactions grouped by day, newest first, in one list card, with delete confirmation. */
export function HistoryList({ txs, showGoal = false }: { txs: Tx[]; showGoal?: boolean }) {
  const s = useApp();
  const grouped: { day: string; items: Tx[] }[] = [];
  for (const tx of txs) {
    const k = dayKey(tx.date);
    const last = grouped[grouped.length - 1];
    if (last && last.day === k) last.items.push(tx);
    else grouped.push({ day: k, items: [tx] });
  }
  if (!grouped.length) return <p className="card p-6 text-center text-[15px] text-muted-foreground">{t('history.empty')}</p>;
  return (
    <div className="list-card">
      {grouped.map((grp) => (
        <div key={grp.day} className="px-4 pt-3 pb-0.5">
          <p className="text-[12px] font-semibold text-muted-foreground">{relDay(grp.items[0].date)}</p>
          <div className="divide-y divide-border">
            {grp.items.map((tx) => (
              <TxRow
                key={tx.id}
                tx={tx}
                goal={s.goals.find((g) => g.id === tx.goalId)}
                showGoal={showGoal}
                showDate={false}
                onDelete={() => void removeTx(tx)}
              />
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}

async function removeTx(tx: Tx) {
  const ok = await confirmDialog({
    // a drop into a sealed alkansya: its amount is not shown here either
    title: t(tx.sealed ? 'alk.deleteDropTitle' : 'history.deleteTitle'),
    message: tx.sealed ? t('alk.deleteDrop') : t(tx.type === 'deposit' ? 'history.deleteIn' : 'history.deleteOut', { amount: money(tx.amount) }),
    confirm: t('common.delete'),
    danger: true,
  });
  if (ok) {
    if (deleteTx(tx.id)) toast({ text: t('history.deleted') });
  }
}

/** "Recent": the latest few entries in one list card; "See all" expands to the full, day-grouped list. */
export function RecentList({ txs }: { txs: Tx[] }) {
  const s = useApp();
  const [all, setAll] = useState(false);
  return (
    <section className="flex flex-col gap-2.5">
      <div className="flex min-h-[22px] items-center justify-between">
        <h2 className="section-title">{t('home.recent')}</h2>
        {txs.length > 3 && (
          <button onClick={() => (tap(), setAll(!all))} className="press -my-[11px] flex h-11 items-center px-0.5 text-[13px] font-semibold text-muted-foreground hover:text-foreground">
            {all ? t('history.title') : t('common.seeAll')}
          </button>
        )}
      </div>
      {all ? (
        <HistoryList txs={txs} />
      ) : txs.length ? (
        <div className="list-card">
          {txs.slice(0, 3).map((tx) => (
            <div key={tx.id} className="px-4">
              <TxRow tx={tx} goal={s.goals.find((g) => g.id === tx.goalId)} showGoal={false} onDelete={() => void removeTx(tx)} />
            </div>
          ))}
        </div>
      ) : (
        <p className="card p-6 text-center text-[15px] text-muted-foreground">{t('history.empty')}</p>
      )}
    </section>
  );
}

/** Sticky bottom bar on a pocket's page: "Take out" (outline) and "Add savings" (black). */
export function PocketBar({ goal, saved, amount }: { goal: Goal; saved: number; amount?: number }) {
  return (
    <div className="sticky bottom-0 z-10 grid grid-cols-[minmax(0,1fr)_minmax(0,2fr)] gap-2.5 border-t border-border bg-background px-5 pt-3 pb-[max(20px,env(safe-area-inset-bottom))]">
      <Button size="lg" variant="outline" disabled={saved <= 0} onClick={() => openSheet({ name: 'save', goalId: goal.id, kind: 'withdraw' })}>
        {t('fund.takeOut')}
      </Button>
      <Button size="lg" onClick={() => (tap('medium'), openSheet({ name: 'save', goalId: goal.id, amount }))}>
        {t('save.title')}
      </Button>
    </div>
  );
}

/** Where the pocket's money is kept, as a small badge and name. */
export function KeptIn({ goal }: { goal: Goal }) {
  const place = placeById(goal.where);
  if (!place) return null;
  return (
    <p className="flex items-center gap-2 text-[13px] text-muted-foreground">
      <PlaceBadge place={place} size={20} />
      {placeName(place)}
    </p>
  );
}

/** A broken alkansya's bar: "Take out" (outline) and "Start a new alkansya" (black). */
function BrokenBar({ goal, saved }: { goal: Goal; saved: number }) {
  return (
    <div className="sticky bottom-0 z-10 grid grid-cols-[minmax(0,1fr)_minmax(0,2fr)] gap-2.5 border-t border-border bg-background px-5 pt-3 pb-[max(20px,env(safe-area-inset-bottom))]">
      <Button size="lg" variant="outline" disabled={saved <= 0} onClick={() => openSheet({ name: 'save', goalId: goal.id, kind: 'withdraw' })}>
        {t('fund.takeOut')}
      </Button>
      <Button size="lg" onClick={() => (tap('medium'), openSheet({ name: 'goal', preset: { seal: { opensOn: dayKey(addMonths(new Date(), 6)) } } }))}>
        {t('alk.startNew')}
      </Button>
    </div>
  );
}

export function GoalDetail({ id }: { id: string }) {
  const s = useApp();
  const goal = s.goals.find((g) => g.id === id);
  const st = goal ? goalStats(goal, s.txs) : null;
  const history = useMemo(() => s.txs.filter((x) => x.goalId === id).sort((a, b) => b.date.localeCompare(a.date)), [s.txs, id]);
  const flows = useMemo(() => flowSeries(s.txs, id, 6), [s.txs, id]);
  const suggested = st?.daily ?? (st?.pace ? Math.round(st.pace) : 100);
  const [whatIf, setWhatIf] = useState<number | null>(null);
  if (!goal || !st) return <PageHeader title={t('goal.title')} />;
  // a sealed alkansya has its own page: no amount anywhere on it
  if (isSealed(goal)) return <AlkansyaDetail goal={goal} />;
  const broken = isBroken(goal);

  const perDay = whatIf ?? Math.max(10, Math.round(suggested / 10) * 10);
  const maxSlider = Math.max(500, Math.ceil((suggested * 3) / 100) * 100);
  const wiDays = st.remaining > 0 ? Math.ceil(st.remaining / perDay) : 0;
  const wiEta = addDays(new Date(), wiDays);
  const wiDiff = st.daysLeft != null ? st.daysLeft - wiDays : null;

  const avg = flows.reduce((sum, x) => sum + x.inflow, 0) / flows.length;
  const maxIn = Math.max(1, ...flows.map((x) => x.inflow));
  const statusKey: Record<typeof st.status, Key> = { done: 'status.done', ontrack: 'status.ontrack', behind: 'status.behind', open: 'status.open', new: 'status.new' };
  const finish =
    st.eta && st.pace
      ? t('goal.finishAt', { pace: money(st.pace), date: fmtDate(st.eta, true) }) + (st.aheadDays != null ? ' ' + t(st.aheadDays >= 0 ? 'goal.finishEarly' : 'goal.finishLate', { time: humanDays(Math.abs(st.aheadDays)) }) : '')
      : t('goal.finishNone');

  return (
    <div className="flex min-h-full flex-col">
      <PageHeader title={t(broken ? 'alk.title' : 'goal.title')} muted right={<IconButton icon="edit" label={t(broken ? 'alk.edit' : 'goal.edit')} onClick={() => openSheet({ name: 'goal', id: goal.id })} />} />
      <div className="flex flex-1 flex-col gap-6 px-5 pt-1 pb-6">
        {/* ── name, saved of target, progress ── */}
        <section className="flex flex-col gap-1.5">
          {/* the goal's photo: blurred at the start, sharper with every peso, clear at 100% */}
          {goal.photo && !broken && (
            <div className="relative mb-3">
              <GoalPhoto src={goal.photo} pct={st.pct} blur={22} className="h-[188px] w-full rounded-[24px]" alt={t('photo.alt', { name: goal.name })} />
              <span className="num absolute bottom-3 left-3 inline-flex h-7 items-center gap-1.5 rounded-full bg-black/55 px-3 text-[12px] font-semibold text-white">
                <Icon name="camera" size={13} stroke={2.2} />
                {st.pct >= 100 ? t('photo.revealed') : t('photo.reveal', { pct: pctLabel(st.pct) })}
              </span>
            </div>
          )}
          {broken && <AlkansyaJar size={96} state="broken" className="-mb-1 -ml-2 self-start" />}
          <h1 className="text-[26px] leading-8">
            <EmojiText text={goal.name} />
          </h1>
          <KeptIn goal={goal} />
          <div className="mt-1 flex flex-wrap items-baseline gap-x-2">
            <span className="money-xl">{money(st.saved)}</span>
            {broken ? (
              <span className="text-[15px] text-muted-foreground">{tn('alk.drops', st.drops)}</span>
            ) : (
              <span className="num text-[15px] text-muted-foreground">{t('common.of', { amount: money(goal.target) })}</span>
            )}
          </div>
          <Bar pct={st.pct} height={8} className="mt-2.5" label={t('wallet.saved', { pct: pctLabel(st.pct) })} />
          <div className="mt-1 flex justify-between gap-3 text-[13px] text-muted-foreground">
            <span className="num">{broken ? t('alk.sealedOn', { date: fmtDate(goal.createdAt) }) : t('wallet.saved', { pct: pctLabel(st.pct) })}</span>
            <span className="num">{broken ? finishLabel(goal, st) : st.done ? (goal.completedAt ? t('goal.completedOn', { date: fmtDate(goal.completedAt) }) : t('status.done')) : t('wallet.toGo', { amount: money(st.remaining) })}</span>
          </div>
        </section>

        {/* ── your plan ── */}
        {!st.done && (
          <section className="card flex flex-col gap-3.5 px-5 py-[18px]">
            <div className="flex items-baseline justify-between gap-3">
              <h2 className="section-title">{t('goal.yourPlan')}</h2>
              <span className="text-[13px] text-muted-foreground">{goal.deadline ? t('goal.by', { date: fmtDate(goal.deadline, true) }) : t('goal.noDeadline')}</span>
            </div>
            <div className="grid grid-cols-3 gap-3">
              {(
                [
                  ['plan.daily', st.daily],
                  ['plan.weekly', st.weekly],
                  ['plan.monthly', st.monthly],
                ] as [Key, number | null][]
              ).map(([k, v]) => (
                <div key={k} className="flex min-w-0 flex-col gap-0.5">
                  <span className="num font-display truncate text-[20px] leading-[26px]">{v != null ? money(Math.ceil(v), { cents: false, compact: v >= 100000 }) : '—'}</span>
                  <span className="text-[12px] text-muted-foreground">{t(k)}</span>
                </div>
              ))}
            </div>
            <div className="flex items-start gap-2.5 rounded-[12px] bg-muted px-3 py-2.5 text-[13px] leading-[18px] font-medium text-foreground">
              <Icon name="clock" size={18} className="mt-px shrink-0" />
              <span>
                <b className="font-bold">{t(statusKey[st.status])}.</b> {finish}
              </span>
            </div>
          </section>
        )}

        <RecentList txs={history} />

        {/* ── what if ── */}
        {!st.done && (
          <section className="card flex flex-col gap-2 p-4">
            <div className="flex items-center justify-between gap-3">
              <h2 className="section-title">{t('goal.whatIf')}</h2>
              <p className="num font-display text-[18px]">
                {money(perDay)}
                <span className="text-[13px] font-semibold text-muted-foreground">{t('unit.slashDay')}</span>
              </p>
            </div>
            <input
              type="range"
              min={10}
              max={maxSlider}
              step={10}
              value={perDay}
              onChange={(e) => setWhatIf(Number(e.target.value))}
              style={{ ['--fill' as string]: `${((perDay - 10) / (maxSlider - 10)) * 100}%` }}
              aria-label={t('goal.whatIf')}
            />
            <div className="flex items-center justify-between gap-3 border-t border-border pt-3">
              <div>
                <p className="text-[12px] text-muted-foreground">{t('goal.youFinish')}</p>
                <p className="text-[15px] font-semibold">{fmtDate(wiEta, true)}</p>
              </div>
              <div className="text-right">
                <p className="text-[12px] text-muted-foreground">{t('goal.fromNow', { time: humanDays(wiDays) })}</p>
                {wiDiff != null && <p className={cx('text-[13px] font-bold', wiDiff >= 0 ? 'text-success' : 'text-destructive')}>{t(wiDiff >= 0 ? 'goal.early' : 'goal.late', { time: humanDays(Math.abs(wiDiff)) })}</p>}
              </div>
            </div>
            <p className="text-[12px] text-muted-foreground">{t('goal.equals', { week: money(roundUp(perDay * 7)), month: money(roundUp(perDay * 30)) })}</p>
          </section>
        )}

        {/* ── saving analytics ── */}
        <section className="card p-4">
          <h2 className="section-title">{t('goal.analytics')}</h2>
          <p className="num mt-0.5 text-[13px] text-muted-foreground">{t('goal.avgMonth', { amount: money(Math.round(avg)) })}</p>
          <div className="mt-4 flex h-[120px] gap-3">
            {flows.map((x, i) => {
              const last = i === flows.length - 1;
              return (
                <div key={i} className="flex flex-1 flex-col items-center gap-2">
                  <div className="flex w-full flex-1 items-end justify-center">
                    <div className={cx('w-full max-w-[28px] rounded-[8px]', last ? 'bg-honey' : 'bg-track')} style={{ height: `${Math.max(4, (x.inflow / maxIn) * 100)}%` }} title={money(x.inflow)} />
                  </div>
                  <span className={cx('text-[12px]', last ? 'font-semibold text-foreground' : 'text-muted-foreground')}>{monthShort(x.month.getMonth())}</span>
                </div>
              );
            })}
          </div>
        </section>

        <Button
          variant="ghost"
          block
          icon="archive"
          className="text-muted-foreground"
          onClick={async () => {
            const ok = await confirmDialog({ title: t('goal.archiveTitle', { name: goal.name }), message: t('goal.archiveBody'), confirm: t('common.archive') });
            if (ok) {
              back();
              setTimeout(() => updateGoal(goal.id, { archived: true }), 250);
              toast({ text: t('goal.archived') });
            }
          }}
        >
          {t('goal.archive')}
        </Button>
      </div>

      {broken ? <BrokenBar goal={goal} saved={st.saved} /> : <PocketBar goal={goal} saved={st.saved} amount={st.done ? undefined : st.daily ?? undefined} />}
    </div>
  );
}
