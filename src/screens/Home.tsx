import { useEffect, useMemo, useRef, useState } from "react";
import { useApp } from "../lib/store";
import {
  daysToOpen,
  fundsOnly,
  goalStats,
  goalsOnly,
  isAlkansya,
  isReady,
  sealProgress,
  streakInfo,
  totals,
} from "../lib/calc";
import {
  addDays,
  dayKey,
  fmtDate,
  greeting,
  startOfDay,
  weekdayShort,
} from "../lib/dates";
import { money, pctLabel } from "../lib/format";
import { t, tn } from "../lib/i18n";
import { openSheet, push, setSavingsView, setTab } from "../lib/ui";
import { Avatar, Ring, cx, tap } from "../components/ui";
import { Icon } from "../components/Icon";
import { GoalGlyph, finishLabel, sealedLabel, todayFocus } from "../components/GoalBits";
import { Hachi, type HachiMood } from "../components/Hachi";
import { HiveCell } from "../components/Hive";
import { SplitMoney } from "../components/WalletCard";
import { SwipeDeck } from "../components/SwipeDeck";
import { placeById } from "../components/Place";
import { EmojiIcon, EmojiText } from "../components/EmojiIcon";
import { WalletPocket } from "../components/WalletPocket";
import { ScreenCheck, useScreenCheckTrigger } from "../components/ScreenCheck";
import { isSplashShowing } from "../components/Splash";
import { DebtHomeCard } from "./Debts";

const reducedMotion = () =>
  typeof window !== "undefined" &&
  !!window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;

/** Counts from 0 up to `target` over `ms` (ease-out) when the screen mounts; later changes jump. */
function useCountUp(target: number, ms = 600) {
  const [v, setV] = useState(() => (reducedMotion() ? target : 0));
  const done = useRef(false);
  useEffect(() => {
    // under the launch screen nobody sees the count, so it would only cost frames: jump instead
    if (done.current || reducedMotion() || isSplashShowing()) {
      done.current = true;
      setV(target);
      return;
    }
    let raf = 0;
    const t0 = performance.now();
    const step = (now: number) => {
      const p = Math.min(1, (now - t0) / ms);
      const e = 1 - Math.pow(1 - p, 3);
      setV(target * e);
      if (p < 1) raf = requestAnimationFrame(step);
      else done.current = true;
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [target, ms]);
  return v;
}

// the order the Wallet stacks its accounts in: e-wallets, banks, cash, then pockets without a place
const GROUP_ORDER = ["ewallet", "bank", "cash"];
const groupRank = (where?: string) => {
  const g = placeById(where)?.group;
  return g ? GROUP_ORDER.indexOf(g) : GROUP_ORDER.length;
};

/**
 * Home, on the light neutral ground: the name and greeting with the black "Add savings" button and
 * the avatar; the charcoal wallet with the total savings and this month's change on its front and
 * the first accounts in its slot (its eye button hides or shows every balance); the streak card
 * with this week as honeycomb cells; the "Today" deck (one swipeable card per goal in today's
 * mission, Hachi on the focus card) and the goals as rows on one card.
 */
export function Home() {
  const s = useApp();
  const now = new Date();
  const tot = useMemo(() => totals(s), [s]);
  const st = useMemo(() => streakInfo(s.txs), [s.txs]);
  const today = useMemo(() => todayFocus(s), [s]);
  const first = s.name.split(" ")[0] || t("home.there");

  // goals with a target date, soonest first (for Hachi's mood)
  const due = useMemo(
    () =>
      goalsOnly(s)
        .filter((g) => g.deadline)
        .map((g) => ({ g, st: goalStats(g, s.txs) }))
        .filter((x) => !x.st.done),
    [s],
  );
  // every goal: open ones first, finished ones after
  const goals = useMemo(() => {
    const all = goalsOnly(s).map((g) => ({ g, st: goalStats(g, s.txs) }));
    return [...all.filter((x) => !x.st.done), ...all.filter((x) => x.st.done)];
  }, [s]);
  // the first three accounts, in the Wallet's order, for the cards peeking out of the pocket
  const pocket = useMemo(() => {
    const open = [...fundsOnly(s), ...goalsOnly(s)]
      .map((g) => ({ g, st: goalStats(g, s.txs) }))
      .filter((x) => !x.st.done);
    return open
      .map((x, i) => ({ ...x, i }))
      .sort((a, b) => groupRank(a.g.where) - groupRank(b.g.where) || a.i - b.i)
      .slice(0, 3)
      .map(({ g, st }) => ({ g, saved: st.saved, label: st.sealed ? t("alk.sealed") : undefined }));
  }, [s]);

  const { focus, focusLeft, allDone } = today;
  const nudge = !s.txs.length
    ? t("home.nudge.first")
    : allDone
      ? t("home.nudge.allDone", { n: st.current })
      : st.atRisk && now.getHours() >= 18
        ? t("home.nudge.atRisk", { n: st.current, amount: money(20) })
        : focus
          ? t("home.nudge.start", {
              amount: money(focusLeft),
              name: focus.g.name,
            })
          : t("home.nudge.startSmall");

  // Hachi's pose follows the situation; a tap makes him jump in surprise for a moment.
  const [poke, setPoke] = useState(0);
  useEffect(() => {
    if (!poke) return;
    const id = setTimeout(() => setPoke(0), 1100);
    return () => clearTimeout(id);
  }, [poke]);
  const [screenCheck, setScreenCheck] = useState(false);
  const checkTap = useScreenCheckTrigger(() => setScreenCheck(true));
  const hour = now.getHours();
  const savedToday = st.savedToday;
  const mood: HachiMood = poke
    ? "surprised"
    : !s.txs.length
      ? "wave"
      : allDone
        ? "cheer"
        : st.atRisk && hour >= 18
          ? "sad"
          : (hour >= 22 || hour < 5) && !savedToday
            ? "sleepy"
            : due.some((x) => x.st.status === "behind")
              ? "determined"
              : savedToday
                ? "proud"
                : hour < 12
                  ? "wave"
                  : "think";

  const last7 = Array.from({ length: 7 }, (_, i) =>
    addDays(startOfDay(), i - 6),
  );
  const todayK = dayKey();
  const saveCta = focus && focusLeft > 0;
  const totalText = money(tot.total);
  const shown = goals.slice(0, 5);

  // The total counts up on mount. The cents (when the total has any) are dimmed and smaller.
  const hasCents = !Number.isInteger(Math.round(tot.total * 100) / 100);
  const counted = useCountUp(tot.total);
  const countText = money(counted, { cents: hasCents });
  const [whole, cents] = hasCents
    ? [countText.slice(0, -3), countText.slice(-3)]
    : [countText, ""];

  // The normal "save toward a goal" state shows the goal and the amount on their own; every other
  // state (first run, all done, streak at risk, nothing to focus on) keeps one short nudge line.
  const focusView =
    s.txs.length > 0 && !allDone && !(st.atRisk && hour >= 18) && saveCta;
  // the Today deck: one card per goal in today's mission, the focus goal first
  const todayCards = focus
    ? [focus, ...today.mission.filter((m) => m.g.id !== focus.g.id)]
    : [];
  const savedDays = last7.filter((d) => st.days.has(dayKey(d))).length;
  const month = tot.thisMonth;

  // today's empty cell opens Add savings with today's amount; the hero pill opens it on the focus
  // goal with an empty amount (today's target is one tap away as a quick chip there)
  const openSave = (withAmount = true) =>
    openSheet(
      saveCta
        ? {
            name: "save",
            goalId: focus!.g.id,
            amount: withAmount ? focusLeft : undefined,
          }
        : { name: "save" },
    );

  return (
    <div className="flex min-h-full flex-col px-5 pt-safe pb-[calc(var(--tb-bottom)+82px)]">
      {/* ══ greeting, add savings and the profile ══ */}
      <header className="flex items-center justify-between gap-3 pt-2">
        <div className="min-w-0">
          <h1 className="truncate text-[24px] leading-[30px]">
            {first}
          </h1>
          {/* five quick taps on the greeting open the hidden screen check (for testing on a phone) */}
          <p
            onClick={checkTap}
            className="truncate text-[14px] leading-5 font-medium text-muted-foreground"
          >
            {greeting(now)}
          </p>
        </div>
        <div className="flex shrink-0 items-center gap-2.5">
          <button
            onClick={() => {
              tap("medium");
              openSave(false);
            }}
            className="press icon-btn-ink"
            aria-label={t("save.title")}
          >
            <Icon name="plus" size={18} />
          </button>
          <button
            onClick={() => (tap(), push({ name: "profile" }))}
            className="press icon-btn"
            aria-label={t("settings.title")}
          >
            <Avatar src={s.avatar} name={first} size={36} />
          </button>
        </div>
      </header>

      {/* ══ the wallet: the total on its charcoal front (opens Statistics), the first accounts
           tucked in its slot or standing out ══ */}
      <div className="mt-5">
        <WalletPocket
          accounts={pocket}
          onOpenAccount={(g) =>
            push(g.kind === "goal" ? { name: "goal", id: g.id } : { name: "fund", id: g.id })
          }
          summary={{
            label: t("home.total"),
            note: tot.sealedCount ? tn("alk.plusSealedShort", tot.sealedCount) : undefined,
            noteFull: tot.sealedCount ? tn("alk.plusSealed", tot.sealedCount) : undefined,
            text: totalText,
            figure: (
              <>
                {whole}
                {cents && <span className="pocket-total-cents" style={{ fontSize: "0.6em" }}>{cents}</span>}
              </>
            ),
            month,
            monthText: t("home.thisMonth", { amount: money(month, { sign: month > 0 }) }),
            monthMasked: t("home.thisMonth", { amount: "₱•••" }),
            onOpen: () => push({ name: "stats" }),
          }}
        />
      </div>

      {/* ══ streak: the count (opens Plan) and this week as seven comb cells ══ */}
      <section className="card mt-4 px-4 pt-3.5 pb-3">
        <div className="flex items-center justify-between gap-3">
          <span className="font-display text-[15px] leading-5">
            {tn("home.streak", st.current)}
          </span>
          <button
            onClick={() => {
              tap();
              setTab("track");
            }}
            className="press -my-3 -mr-2 inline-flex min-h-11 items-center px-2 text-[13px] leading-4 font-semibold text-muted-foreground"
            aria-label={`${tn("home.streak", st.current)}. ${t("home.weekDots", { n: savedDays })}. ${t("common.seeAll")}`}
          >
            {t("common.seeAll")}
          </button>
        </div>
        <div className="mt-2 flex items-center justify-between">
          {last7.map((d) => {
            const k = dayKey(d);
            const on = st.days.has(k);
            const isToday = k === todayK;
            const day = `${weekdayShort(d.getDay())}, ${fmtDate(d)}`;
            return (
              <button
                key={k}
                onClick={() => {
                  tap();
                  if (isToday && !on) openSave();
                  else openSheet({ name: "day", key: k });
                }}
                className="press grid h-12 w-11 place-items-center rounded-[12px]"
                aria-label={
                  isToday && !on
                    ? t("home.cellToday")
                    : t(on ? "home.cellSaved" : "home.cellMissed", {
                        date: day,
                      })
                }
              >
                <HiveCell
                  width={34}
                  state={
                    on
                      ? isToday
                        ? "savedToday"
                        : "saved"
                      : isToday
                        ? "today"
                        : "missed"
                  }
                  letter={weekdayShort(d.getDay()).slice(0, 1)}
                />
              </button>
            );
          })}
        </div>
      </section>

      {/* ══ Today: one card per goal in today's mission (or one card with a nudge) ══ */}
      <div className="mt-4">
        {focusView ? (
          <SwipeDeck
            items={todayCards}
            getKey={(m) => m.g.id}
            label={t("home.today")}
            describe={(m) =>
              `${m.g.name}, ${money(Math.max(0, m.need - m.st.savedToday))}`
            }
            cardHeight={132}
            peek={8}
            dim={[0.97, 0.94]}
            renderCard={(m) => {
              const left = Math.max(0, m.need - m.st.savedToday);
              const isFocus = m.g.id === focus!.g.id;
              const doneToday = left <= 0;
              return (
                <section className="today-tint relative flex h-full flex-col justify-between overflow-hidden rounded-[24px] p-[18px]">
                  {isFocus && (
                    <button
                      onClick={() => {
                        tap("medium");
                        setPoke((n) => n + 1);
                      }}
                      className="absolute top-2.5 right-4"
                      aria-label={t("home.askHachi")}
                    >
                      <Hachi mood={mood} size={64} facing="left" animate />
                    </button>
                  )}
                  <div
                    className={cx(
                      "relative flex flex-col",
                      isFocus && "max-w-[calc(100%-76px)]",
                    )}
                  >
                    <span className="today-sub text-[13px] leading-[18px] font-semibold">
                      {t("home.today")}
                    </span>
                    <p className="font-display truncate text-[15px] leading-5">
                      {m.g.name}
                    </p>
                  </div>
                  <div className="relative flex items-end justify-between gap-3">
                    <SplitMoney
                      text={money(doneToday ? m.st.savedToday : left)}
                      className="num font-display min-w-0 truncate text-[30px] leading-[34px]"
                    />
                    {doneToday ? (
                      <span className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-full bg-success-tint pr-3.5 pl-2 text-[14px] font-bold text-success">
                        <span className="grid h-5 w-5 place-items-center rounded-full bg-success text-white">
                          <Icon name="check" size={12} stroke={2.8} />
                        </span>
                        {t("ui.goalDone")}
                      </span>
                    ) : (
                      <button
                        onClick={() => {
                          tap("medium");
                          openSheet({
                            name: "save",
                            goalId: m.g.id,
                            amount: left,
                          });
                        }}
                        className="press ink-pill inline-flex h-10 shrink-0 items-center rounded-full px-5 text-[15px]"
                        aria-label={`${t("common.save")} ${money(left)}: ${m.g.name}`}
                      >
                        {t("common.save")}
                      </button>
                    )}
                  </div>
                </section>
              );
            }}
          />
        ) : (
          <section className="today-tint relative flex h-[132px] flex-col justify-between overflow-hidden rounded-[24px] p-[18px]">
            <button
              onClick={() => {
                tap("medium");
                setPoke((n) => n + 1);
              }}
              className="absolute top-1/2 right-4 -translate-y-1/2"
              aria-label={t("home.askHachi")}
            >
              <Hachi mood={mood} size={64} facing="left" animate />
            </button>
            <div className="relative flex max-w-[calc(100%-76px)] flex-col">
              <span className="today-sub text-[13px] leading-[18px] font-semibold">
                {t("home.today")}
              </span>
              <p className="line-clamp-2 text-[15px] leading-5 font-bold">
                {nudge}
              </p>
            </div>
            <button
              onClick={() => {
                tap("medium");
                if (saveCta)
                  openSheet({
                    name: "save",
                    goalId: focus!.g.id,
                    amount: focusLeft,
                  });
                else if (!s.txs.length || !goals.length)
                  openSheet({ name: "save" });
                else setTab("coach");
              }}
              className="press ink-pill relative inline-flex h-10 items-center gap-1.5 self-start rounded-full px-5 text-[15px]"
            >
              {saveCta
                ? t("home.saveNow", { amount: money(focusLeft) })
                : !s.txs.length || !goals.length
                  ? t("save.title")
                  : t("home.askHachi")}
            </button>
          </section>
        )}
      </div>

      {/* ══ Utang & Pautang: only while there are open entries ══ */}
      <DebtHomeCard />

      {/* ══ goals: one card of rows, each with its colour tile, what is left and a honey ring ══ */}
      <section className="mt-7">
        <div className="flex items-center justify-between gap-3">
          <h2 className="section-title">{t("home.goals")}</h2>
          <div className="flex items-center gap-3">
            <button
              onClick={() => {
                tap();
                openSheet({ name: "goal" });
              }}
              className="press icon-btn"
              aria-label={t("goal.create")}
            >
              <Icon name="plus" size={18} />
            </button>
            {goals.length > 0 && (
              <button
                onClick={() => {
                  tap();
                  setTab("savings");
                  setSavingsView("goals");
                }}
                className="press -my-2 flex h-11 items-center text-[15px] text-muted-foreground hover:text-foreground"
              >
                {t("common.seeAll")}
              </button>
            )}
          </div>
        </div>

        <div className="list-card mt-3">
          {shown.map(({ g, st: gs }) => (
            <button
              key={g.id}
              onClick={() => (
                tap(),
                push(
                  g.kind === "goal"
                    ? { name: "goal", id: g.id }
                    : { name: "fund", id: g.id },
                )
              )}
              className="press flex h-[72px] w-full items-center gap-3.5 px-4 text-left"
              aria-label={
                gs.sealed
                  ? `${g.name}, ${sealedLabel(gs)}, ${isReady(g) ? t("alk.ready") : tn("alk.opensIn", daysToOpen(g))}`
                  : `${g.name}, ${pctLabel(gs.pct)}`
              }
            >
              <span className="chip h-10 w-10 overflow-hidden text-foreground">
                <GoalGlyph goal={g} pct={gs.pct} />
              </span>
              <span className="flex min-w-0 flex-1 flex-col">
                <span className="truncate text-[15px] leading-[20px] font-bold">
                  <EmojiText text={g.name} />
                </span>
                <span className={cx("num mt-0.5 truncate text-[13px] leading-[18px] font-medium", gs.sealed && isReady(g) ? "font-semibold text-honey-ink" : "text-muted-foreground")}>
                  {gs.sealed
                    ? // past its opening day: say so in words, so the user knows to tap it
                      isReady(g)
                      ? t("alk.readyTap")
                      : sealedLabel(gs)
                    : isAlkansya(g)
                      ? finishLabel(g, gs)
                      : t("wallet.toGo", {
                          amount: money(Math.max(0, g.target - gs.saved)),
                        })}
                </span>
              </span>
              {gs.sealed ? (
                // a sealed alkansya: the ring is the time to its opening day, a lock in the middle
                <Ring pct={sealProgress(g)} size={44} stroke={4} color="var(--honey)">
                  <Icon name="lock" size={15} stroke={2.2} />
                </Ring>
              ) : (
                <Ring pct={gs.pct} size={44} stroke={4} color="var(--honey)">
                  <span className="num font-display text-[11px]">
                    {pctLabel(gs.pct)}
                  </span>
                </Ring>
              )}
            </button>
          ))}
          {!goals.length && (
            <button
              onClick={() => {
                tap();
                openSheet({ name: "goal" });
              }}
              className="press flex h-[72px] w-full items-center gap-3.5 px-4 text-left text-[15px] font-semibold text-muted-foreground"
            >
              <span className="grid h-11 w-11 place-items-center rounded-[14px] bg-muted text-foreground">
                <Icon name="plus" size={18} />
              </span>
              {t("home.firstGoal")}
            </button>
          )}
        </div>
      </section>
      <ScreenCheck open={screenCheck} onClose={() => setScreenCheck(false)} />
    </div>
  );
}
