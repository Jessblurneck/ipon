/**
 * Hachi — IPON's offline coach.
 * A small, explainable intent engine: no internet, no account, nothing leaves the device.
 * It reads the user's own goals and transactions to answer questions and log savings.
 * Understands English, Filipino and Taglish; answers in the app language.
 */
import type { AppState, Goal, LogAction, TxType } from './types';
import { activeGoals, goalStats, missionGoals, overallPace, planFor, rankGoals, roundUp, streakInfo, totals } from './calc';
import { addDays, fmtDate, humanDays, monthName } from './dates';
import { money, pctLabel } from './format';
import { levelOf } from './achievements';
import { t, tn, type Key } from './i18n';

export interface CoachReply {
  text: string;
  action?: LogAction;
  chips?: string[];
}

const NUM_WORDS: Record<string, number> = {
  a: 1, an: 1, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12, eighteen: 18, twenty: 20, thirty: 30,
  isa: 1, isang: 1, dalawa: 2, dalawang: 2, tatlo: 3, tatlong: 3, apat: 4, lima: 5, limang: 5, anim: 6, pito: 7, pitong: 7, walo: 8, walong: 8, siyam: 9, sampu: 10, sampung: 10,
};

const UNIT_DAYS: Record<string, number> = {
  day: 1, days: 1, araw: 1, week: 7, weeks: 7, wk: 7, wks: 7, linggo: 7, month: 30, months: 30, mo: 30, mos: 30, buwan: 30, year: 365, years: 365, yr: 365, yrs: 365, taon: 365,
};

// "6 months", "six months", "anim na buwan", "isang taon"
const DURATION_RE = new RegExp(`\\b(\\d+|${Object.keys(NUM_WORDS).join('|')})\\s*(?:na\\s+|ng\\s+)?(${Object.keys(UNIT_DAYS).join('|')})\\b`, 'i');

export function parseDuration(text: string): { days: number; label: string } | null {
  const m = text.toLowerCase().match(DURATION_RE);
  if (!m) return null;
  const n = /^\d+$/.test(m[1]) ? parseInt(m[1], 10) : NUM_WORDS[m[1]];
  const unit = UNIT_DAYS[m[2]];
  if (!n || !unit) return null;
  const label = unit === 1 ? tn('dur.days', n) : unit === 7 ? tn('dur.weeks', n) : unit === 30 ? tn('dur.months', n) : tn('dur.years', n);
  return { days: n * unit, label };
}

/** amounts like ₱1,500 · 1.5k · 300php · 2 thousand · 50 */
export function parseAmounts(text: string): number[] {
  const cleaned = text.toLowerCase().replace(DURATION_RE, ' ');
  const out: number[] = [];
  const re = /(?:₱|php\s?|p(?=\d))?\s?(\d{1,3}(?:,\d{3})+(?:\.\d+)?|\d+(?:\.\d+)?)\s*(k\b|thousand|libo|m\b|million)?/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(cleaned))) {
    let n = parseFloat(m[1].replace(/,/g, ''));
    if (m[2] === 'k' || m[2] === 'thousand' || m[2] === 'libo') n *= 1000;
    if (m[2] === 'm' || m[2] === 'million') n *= 1e6;
    if (n > 0) out.push(Math.round(n * 100) / 100);
  }
  return out;
}

const EMERGENCY_ALIASES = ['emergency', 'ef', 'safety', 'rainy', 'emerg', 'pang-emergency'];
const STOP_WORDS = ['new', 'the', 'for', 'fund', 'my', 'bagong', 'para', 'pondo', 'mga'];

export function matchGoal(text: string, goals: Goal[]): Goal | null {
  const tx = ` ${text.toLowerCase()} `;
  let best: Goal | null = null;
  let bestScore = 0;
  for (const g of goals) {
    let score = 0;
    const name = g.name.toLowerCase();
    if (tx.includes(name)) score += 10;
    if (g.emoji && text.includes(g.emoji)) score += 8;
    for (const w of name.split(/[^a-z0-9ñ]+/)) if (w.length >= 3 && !STOP_WORDS.includes(w) && tx.includes(w)) score += 4;
    if (g.kind === 'emergency') for (const a of EMERGENCY_ALIASES) if (new RegExp(`\\b${a}\\b`).test(tx)) score += 5;
    if (score > bestScore) {
      bestScore = score;
      best = g;
    }
  }
  return best;
}

const DEPOSIT_RE = /\b(sav(e|ed|ing)|ipon|nag-?ipon|mag-?ipon|nakaipon|add(ed)?|deposit(ed)?|put|hulog|naghulog|itabi|tabi|nagtabi|set aside|log)\b|^\+/i;
const WITHDRAW_RE = /\b(withdr[ae]w(n|al)?|took|take out|kinuha|kumuha|kuha|used|use|ginamit|bawas|binawasan|spent|gastos|ginastos|minus)\b|^-/i;
const QUESTION_RE = /\?|\b(how|can i|kaya|should|what if|magkano|paano|ilan)\b/i;

/** "saved 200 for laptop", "+150 phone", "withdrew 500 from emergency", "nag-ipon ng 200 sa laptop" */
export function parseLog(text: string, goals: Goal[], lenient = false): { kind: TxType; amount: number; goal: Goal | null } | null {
  const amounts = parseAmounts(text);
  if (!amounts.length) return null;
  const isW = WITHDRAW_RE.test(text);
  const isD = DEPOSIT_RE.test(text);
  if (!lenient && !isW && !isD) return null;
  if (QUESTION_RE.test(text)) return null;
  const goal = matchGoal(text, goals) ?? (goals.length === 1 ? goals[0] : null);
  return { kind: isW ? 'withdraw' : 'deposit', amount: amounts[0], goal };
}

const TIP_KEYS: Key[] = ['tip.1', 'tip.2', 'tip.3', 'tip.4', 'tip.5', 'tip.6', 'tip.7', 'tip.8', 'tip.9'];
const tip = () => t(TIP_KEYS[Math.floor(Math.random() * TIP_KEYS.length)], { coin: money(20), lunch: money(180), round: money(200) });

const greetRe = /^(hi|hello|hey|yo|kumusta|musta|kamusta|good (morning|afternoon|evening)|magandang)/i;

/** Starter questions, written so the parser above understands them in either language. */
export function starters(goals: Goal[]): string[] {
  const g = goals[0]?.name ?? 'laptop';
  return [t('chip.daily'), t('chip.reach', { amount: money(50000) }), t('chip.prioritize'), t('chip.month'), t('chip.log', { amount: 200, goal: g }), t('chip.tip')];
}

export function reply(input: string, s: AppState, now = new Date()): CoachReply {
  const text = input.trim();
  const lower = text.toLowerCase();
  const goals = activeGoals(s);
  const tot = totals(s, now);
  const st = streakInfo(s.txs, now);
  const first = s.name ? s.name.split(' ')[0] : t('coach.friend');

  if (!text) return help();

  if (greetRe.test(lower)) {
    return {
      text: [
        t('coach.hi', { name: first, total: money(tot.total) }),
        st.current ? t('coach.hiStreak', { n: st.current }) : '',
        st.savedToday ? t('coach.hiLogged') : t('coach.hiNotYet'),
      ].filter(Boolean).join(' '),
      chips: [t('chip.daily'), t('chip.prioritize'), t('chip.month')],
    };
  }

  if (/\b(thanks|thank you|salamat|ty)\b/i.test(lower)) return { text: t('coach.thanks') };

  // ── log a deposit / withdrawal ─────────────────────────
  const log = parseLog(text, goals);
  if (log) {
    if (!goals.length) return { text: t('coach.needGoal') };
    if (!log.goal)
      return {
        text: t(log.kind === 'deposit' ? 'coach.whichIn' : 'coach.whichOut', { amount: money(log.amount) }),
        chips: goals.slice(0, 4).map((g) => t(log.kind === 'deposit' ? 'chip.log' : 'chip.logOut', { amount: log.amount, goal: g.name })),
      };
    const gs = goalStats(log.goal, s.txs, now);
    if (log.kind === 'withdraw' && gs.saved <= 0) return { text: t('coach.empty', { goal: `${log.goal.emoji} **${log.goal.name}**` }) };
    return {
      text:
        log.kind === 'deposit'
          ? t('coach.confirmIn', { amount: money(log.amount), goal: `${log.goal.emoji} **${log.goal.name}**` })
          : t('coach.confirmOut', { amount: money(Math.min(log.amount, gs.saved)), goal: `${log.goal.emoji} **${log.goal.name}**` }),
      action: { kind: log.kind, amount: log.amount, goalId: log.goal.id },
    };
  }

  // ── "can I reach ₱50,000 in six months?" ───────────────
  if (/\b(can i|could i|kaya ko|kaya ba|possible|reach|afford|enough|maabot|makaipon)\b/i.test(lower)) {
    const amounts = parseAmounts(text);
    const dur = parseDuration(text);
    const g = matchGoal(text, goals);
    if (amounts.length && dur) return feasibility(amounts[0], dur.days, dur.label, s, now);
    if (g) return goalEta(g, s, now);
    if (amounts.length) return feasibility(amounts[0], 180, tn('dur.months', 6), s, now, true);
  }

  // ── what if ───────────────────────────────────────────
  if (/what if|paano kung|if i save|kung mag-?ipon/i.test(lower)) {
    const amounts = parseAmounts(text);
    const g = matchGoal(text, goals) ?? rankGoals(s, now)[0]?.goal;
    if (!g) return { text: t('coach.whatIfNoGoal') };
    if (!amounts.length) return { text: t('coach.whatIfNoAmount', { amount: money(300) }) };
    let perDay = amounts[0];
    if (/week|linggo/i.test(lower)) perDay = amounts[0] / 7;
    else if (/month|buwan/i.test(lower)) perDay = amounts[0] / 30;
    const gs = goalStats(g, s.txs, now);
    if (gs.done) return { text: t('coach.alreadyDone', { goal: `${g.emoji} **${g.name}**` }) };
    if (g.target <= 0) return { text: t('coach.noTarget', { goal: `${g.emoji} **${g.name}**` }) };
    const days = Math.ceil(gs.remaining / perDay);
    let extra = '';
    if (g.deadline && gs.daysLeft != null) {
      const diff = gs.daysLeft - days;
      extra = ' ' + (diff >= 0 ? t('coach.whatIfEarly', { time: humanDays(diff) }) : t('coach.whatIfLate', { time: humanDays(-diff), daily: money(gs.daily ?? 0) }));
    }
    return {
      text: t('coach.whatIf', { perDay: money(perDay), goal: `${g.emoji} **${g.name}**`, target: money(g.target), date: fmtDate(addDays(now, days), true), time: humanDays(days) }) + extra,
    };
  }

  // ── prioritize ─────────────────────────────────────────
  if (/priorit|uunahin|unahin|focus|which goal|aling goal|first|una/i.test(lower)) {
    const ranked = rankGoals(s, now);
    if (!ranked.length) return { text: missionGoals(s).length ? t('coach.allDone') : t('coach.noGoalsEf') };
    const top = ranked[0];
    const rest = ranked.slice(1, 3).map((x, i) => `${i + 2}. ${x.goal.emoji} ${x.goal.name}`).join('\n');
    const why = top.reasons.slice(0, 2).join(t('coach.and')) || t('rank.momentum');
    return {
      text:
        t('coach.focus', { goal: `${top.goal.emoji} **${top.goal.name}**`, why }) +
        (top.st.daily ? ' ' + t('coach.aim', { daily: money(top.st.daily) }) : '') +
        (rest ? `\n\n${t('coach.then')}\n${rest}` : ''),
      chips: [t('chip.log', { amount: Math.round(top.st.daily ?? 100), goal: top.goal.name }), t('chip.daily')],
    };
  }

  // ── how much did I save ────────────────────────────────
  if (/(how much|magkano).*(did|have|i've|na).*(save|saved|ipon)|this month|last month|this week|today|ngayon|nakaraang buwan/i.test(lower) && !/should|kailangan|dapat/i.test(lower)) {
    if (/last month|nakaraang buwan|noong isang buwan/i.test(lower)) {
      const lm = new Date(now.getFullYear(), now.getMonth() - 1, 1);
      return { text: t('coach.lastMonth', { month: monthName(lm.getMonth()), amount: money(tot.lastMonth) }) };
    }
    if (/this month|buwan/i.test(lower)) return thisMonth();
    if (/week|linggo/i.test(lower)) {
      const delta = tot.prevWeek > 0 ? ((tot.week - tot.prevWeek) / tot.prevWeek) * 100 : null;
      return { text: t('coach.week', { amount: money(tot.week) }) + (delta != null ? ' ' + t('coach.weekDelta', { arrow: delta >= 0 ? '▲' : '▼', pct: Math.abs(Math.round(delta)) }) : '') };
    }
    if (/today|ngayon/i.test(lower))
      return tot.today > 0
        ? { text: t('coach.today', { amount: money(tot.today) }) }
        : { text: t('coach.todayNone'), chips: goals.slice(0, 2).map((g) => t('chip.log', { amount: 100, goal: g.name })) };
    return thisMonth();
  }

  // ── how much should I save ─────────────────────────────
  if (/(how much|magkano).*(should|need|kailangan|dapat)|daily|every day|araw-araw|kada araw|per day|a day|weekly|monthly|kada linggo|kada buwan/i.test(lower)) {
    const g = matchGoal(text, goals);
    if (g) return goalPlan(g, s, now);
    const withPlan = missionGoals(s).map((x) => ({ g: x, st: goalStats(x, s.txs, now) })).filter((x) => !x.st.done);
    if (!withPlan.length) return { text: t('coach.planNoGoal') };
    const dated = withPlan.filter((x) => x.st.daily != null);
    const lines = withPlan.map((x) => `• ${x.g.emoji} ${x.g.name}: ${x.st.daily != null ? `**${t('unit.perDay', { amount: money(x.st.daily) })}**` : t('goal.noDeadline')}`).join('\n');
    const sum = roundUp(dated.reduce((a, x) => a + (x.st.daily ?? 0), 0));
    const wk = /week|linggo/i.test(lower);
    const mo = /month|buwan/i.test(lower);
    const head = wk ? t('unit.perWeek', { amount: money(roundUp(sum * 7)) }) : mo ? t('unit.perMonth', { amount: money(roundUp(sum * 30)) }) : t('unit.perDay', { amount: money(sum) });
    return { text: `${t('coach.planAll', { amount: `**${head}**` })}\n${lines}`, chips: [t('chip.prioritize')] };
  }

  if (/streak|sunod|consistent|tuloy-tuloy/i.test(lower)) {
    return {
      text: st.current
        ? t('coach.streak', { n: st.current, best: st.best }) + ' ' + (st.savedToday ? t('coach.streakSafe') : t('coach.streakKeep'))
        : t('coach.streakNone', { best: st.best, amount: money(20) }),
    };
  }

  if (/emergency|\bef\b|safety net|pang-emergency/i.test(lower)) {
    const ef = goals.find((g) => g.kind === 'emergency');
    if (!ef) return { text: t('coach.efNone') };
    const gs = goalStats(ef, s.txs, now);
    const months = s.settings.monthlyExpenses > 0 ? gs.saved / s.settings.monthlyExpenses : null;
    return {
      text: t('coach.ef', { amount: money(gs.saved), pct: pctLabel(gs.pct), target: money(ef.target) }) + (months != null ? ' ' + t('coach.efMonths', { months: months.toFixed(1) }) : ''),
    };
  }

  if (/when|kailan|eta|finish|matapos|matatapos/i.test(lower)) {
    const g = matchGoal(text, goals) ?? missionGoals(s)[0];
    if (g) return goalEta(g, s, now);
  }

  if (/level|badge|xp|achievement/i.test(lower)) {
    const lv = levelOf(s);
    return { text: t('coach.level', { level: lv.level, title: lv.title, xp: lv.xp, badges: Object.keys(s.badges).length, next: lv.need - lv.into }) };
  }

  if (/tip|advice|payo|motivat|help me save|how to save|paano mag-?ipon/i.test(lower)) return { text: `[[bulb]] ${tip()}`, chips: [t('chip.anotherTip'), t('chip.prioritize')] };
  if (/another|isa pa/i.test(lower)) return { text: `[[bulb]] ${tip()}` };

  const g = matchGoal(text, goals);
  if (g) return goalEta(g, s, now);

  if (/help|what can you|ano kaya mo|anong kaya mo|tulong/i.test(lower)) return help();

  return {
    text: t('coach.unknown'),
    chips: [t('chip.reach', { amount: money(50000) }), t('chip.log', { amount: 200, goal: goals[0]?.name ?? 'laptop' }), t('chip.month'), t('chip.tip')],
  };

  function thisMonth(): CoachReply {
    const delta = tot.lastMonth > 0 ? ((tot.thisMonth - tot.lastMonth) / tot.lastMonth) * 100 : null;
    const cmp =
      delta == null
        ? ''
        : ' ' + (delta >= 0 ? t('coach.monthAhead', { last: money(tot.lastMonth), pct: Math.abs(Math.round(delta)) }) : t('coach.monthBehind', { last: money(tot.lastMonth), pct: Math.round((tot.thisMonth / tot.lastMonth) * 100) }));
    return { text: t('coach.month', { amount: money(tot.thisMonth) }) + cmp + ' ' + t('coach.monthTotal', { total: money(tot.total) }) };
  }

  function help(): CoachReply {
    return { text: t('coach.help'), chips: starters(goals).slice(0, 4) };
  }
}

function feasibility(amount: number, days: number, label: string, s: AppState, now: Date, assumed = false): CoachReply {
  const plan = planFor(amount, days);
  const pace = overallPace(s.txs, now);
  let verdict: string;
  if (pace <= 0) verdict = t('coach.feasNoData');
  else {
    const ratio = pace / plan.daily;
    const etaDays = Math.ceil(amount / pace);
    if (ratio >= 1) verdict = t('coach.feasYes', { pace: money(pace), time: humanDays(etaDays) });
    else if (ratio >= 0.7) verdict = t('coach.feasStretch', { pace: money(pace), more: money(roundUp(plan.daily - pace)) });
    else verdict = t('coach.feasNo', { pace: money(pace), time: humanDays(etaDays), more: money(roundUp(plan.daily - pace)) });
  }
  return {
    text: `${t('coach.feasHead', { amount: money(amount), span: assumed ? t('coach.feasAssumed', { span: label }) : label })}\n${planLines(plan.daily, plan.weekly, plan.monthly)}\n\n${verdict}`,
    chips: [t('chip.prioritize'), t('chip.tip')],
  };
}

const planLines = (d: number, w: number, m: number) =>
  [`• **${t('unit.perDay', { amount: money(d) })}**`, `• **${t('unit.perWeek', { amount: money(w) })}**`, `• **${t('unit.perMonth', { amount: money(m) })}**`].join('\n');

function goalPlan(g: Goal, s: AppState, now: Date): CoachReply {
  const gs = goalStats(g, s.txs, now);
  const name = `${g.emoji} **${g.name}**`;
  if (g.target <= 0) return { text: t('coach.noTarget', { goal: name }) };
  if (gs.done) return { text: t('coach.alreadyDone', { goal: name }) };
  if (gs.daily == null)
    return { text: t('coach.planNoDeadline', { goal: name }) + ' ' + (gs.pace && gs.eta ? t('coach.planPace', { pace: money(gs.pace), date: fmtDate(gs.eta, true) }) : t('coach.planSetDeadline')) };
  return {
    text: `${t('coach.planFor', { goal: name, left: money(gs.remaining), days: gs.daysLeft ?? 0 })}\n${planLines(gs.daily, gs.weekly ?? 0, gs.monthly ?? 0)}`,
    chips: [t('chip.log', { amount: Math.round(gs.daily), goal: g.name })],
  };
}

function goalEta(g: Goal, s: AppState, now: Date): CoachReply {
  const gs = goalStats(g, s.txs, now);
  const name = `${g.emoji} **${g.name}**`;
  if (g.target <= 0) return { text: t('coach.fundBalance', { goal: name, amount: money(gs.saved) }) };
  if (gs.done) return { text: t('coach.funded', { goal: name }) };
  const parts = [t('coach.etaHead', { goal: name, saved: money(gs.saved), target: money(g.target), pct: pctLabel(gs.pct) })];
  parts.push(gs.eta && gs.pace ? t('coach.etaPace', { pace: money(gs.pace), date: fmtDate(gs.eta, true) }) : t('coach.etaNone'));
  if (gs.aheadDays != null) parts.push(gs.aheadDays >= 0 ? t('coach.etaAhead', { time: humanDays(gs.aheadDays) }) : t('coach.etaBehind', { time: humanDays(-gs.aheadDays), daily: money(gs.daily ?? 0) }));
  return { text: parts.join(' '), chips: [t('chip.log', { amount: Math.round(gs.daily ?? 100), goal: g.name }), t('chip.whatIf', { amount: 300, goal: g.name })] };
}
