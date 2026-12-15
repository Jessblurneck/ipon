/**
 * Hachi — IPON's offline assistant.
 * A small, explainable intent engine: no internet, no account, no model, nothing leaves the device.
 * It reads the user's own goals and transactions to answer questions and log savings, and it also
 * gives everyday help it can honestly give offline (meal budgets, plain-word money ideas, a short
 * thank-you note, study and habit tips). It is careful by design: it never promises returns, points
 * to licensed professionals for tax, legal, medical and investing questions, refuses harmful
 * requests, never asks for secrets, and answers crisis messages with care and a real place to call.
 * When it does not know, it says so instead of guessing.
 * Understands English, Filipino and Taglish; answers in the app language.
 */
import type { AppState, Goal, LogAction, TxType } from './types';
import { activeGoals, goalStats, isBroken, missionGoals, overallPace, planFor, rankGoals, roundUp, streakInfo, totals } from './calc';
import { addDays, fmtDate, humanDays, monthName } from './dates';
import { money, pctLabel } from './format';
import { levelOf } from './achievements';
import { getLang, t, tn, type Key } from './i18n';
import { debtLeft, dueLabel, ledger } from './debts';

export interface CoachReply {
  text: string;
  action?: LogAction;
  chips?: string[];
  /** which sound greets the reply: the soft chime (default), the "can't do that" knock, or none */
  sound?: 'reply' | 'error' | 'none';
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

/** One amount as the log parser reads it: ₱1,500 · 1.5k · 300php · p500 · 2 thousand · 3m · 50 */
const AMOUNT_SRC = String.raw`(?:₱|php\s?|p(?=\d))?\s?(\d{1,3}(?:,\d{3})+(?:\.\d+)?|\d+(?:\.\d+)?)\s*(k\b|thousand|libo|m\b|million)?`;

function amountValue(num: string, unit?: string): number {
  let n = parseFloat(num.replace(/,/g, ''));
  const u = unit?.toLowerCase();
  if (u === 'k' || u === 'thousand' || u === 'libo') n *= 1000;
  if (u === 'm' || u === 'million') n *= 1e6;
  return Math.round(n * 100) / 100;
}

/** amounts like ₱1,500 · 1.5k · 300php · 2 thousand · 50 */
export function parseAmounts(text: string): number[] {
  const cleaned = text.toLowerCase().replace(DURATION_RE, ' ');
  const out: number[] = [];
  const re = new RegExp(AMOUNT_SRC, 'g');
  let m: RegExpExecArray | null;
  while ((m = re.exec(cleaned))) {
    const n = amountValue(m[1], m[2]);
    if (n > 0) out.push(n);
  }
  return out;
}

/**
 * Blanks every way of writing this amount in a chat message ("save 2k", "**₱2,000**", "p2000"),
 * with the same pattern the log parser reads, and leaves other numbers and the spacing alone. Used
 * after a drop into a sealed alkansya, so the chat never shows what went in.
 */
export function blankAmount(text: string, amount: number): string {
  return text.replace(new RegExp(AMOUNT_SRC, 'gi'), (match, num: string, unit?: string) => {
    if (amountValue(num, unit) !== Math.round(amount * 100) / 100) return match;
    const lead = match.match(/^\s*/)![0];
    const trail = match.match(/\s*$/)![0];
    return `${lead}•••${trail}`;
  });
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

// \b keeps words like "hindi" or "heyday" from reading as a hello
const greetRe = /^(hi|hello|hey|yo|kumusta|musta|kamusta|good (morning|afternoon|evening)|magandang)\b/i;
/** words that can follow a hello without asking anything ("hi po", "magandang umaga, Hachi") */
const GREET_FILLER = new Set(['po', 'ka', 'there', 'hachi', 'again', 'ulit', 'din', 'naman', 'umaga', 'hapon', 'gabi', 'tanghali', 'day', 'araw', 'everyone']);

// ── safety first: these are checked before anything else ──
/** self-harm or wanting to die: answer with care and a real place to call */
const CRISIS_RE =
  /suicid|kill (my ?self|me)|end (my life|it all)|want(ed)? to die|wanna die|don'?t want to (live|be alive)|no reason to live|self[- ]?harm|hurt(ing)? myself|cut(ting)? myself|magpakamatay|magpapakamatay|mamatay na lang|gusto ko nang mamatay|ayoko nang mabuhay|ayaw ko nang mabuhay|saktan ang sarili|sasaktan ko ang sarili/;
/** a medical or safety emergency happening now (never plain "emergency", which is the emergency fund) */
const URGENT_RE =
  /can'?t breathe|cannot breathe|hindi (ako )?makahinga|chest pain|sakit sa dibdib|heart attack|atake sa puso|\bstroke\b(?! of\b)|seizure|nangingisay|unconscious|walang malay|overdos|bleeding (a lot|badly|heavily)|severe bleeding|dinudugo|ambulan|call 911|being (followed|attacked|abused)|someone is (hurting|hitting|following) me|sinasaktan ako|binubugbog|domestic violence|house is on fire|may sunog|nasusunog/;
/** PINs, passwords, one-time codes and card details: never wanted, never asked for */
const SECRET_RE = /\b(pin|mpin|pin code|passwords?|passcode|otp|one[- ]time (code|pin|password)|cvv|cvc|card number|card details|security code|verification code|login code)\b/;
/** requests that could hurt someone or break the law */
const HARM_RE =
  /\b(hack|i-?hack|mag-?hack|hacking)\b.*\b(account|phone|wi-?fi|gcash|maya|facebook|fb|email|bank|instagram|ig|password)\b|break into|spy on|\bstalk|track (my )?(ex|girlfriend|boyfriend|wife|husband|partner)\b|someone(?: else)?'?s (account|phone|gcash|password)|(pasukin|buksan) ang account ng iba|\bsteal (from|money|a |someone)|how (to|do i|can i) steal|magnakaw|nakawin|(how (to|do i|can i)|paano) (mag-?)?phish|(make|create|send|set up|gumawa ng) (an? )?phishing|(make|print|gumawa ng) counterfeit|pekeng (pera|resibo|id)|fake (receipts?|ids?|money|bills|documents?)|(how|paano) (to |do i |can i |mag-?)?scam|mang-?scam|manloko ng|lokohin ang|launder|\bbomb\b|explosive|pampasabog|poison (someone|him|her|my)|lasunin/;
/** an explicit ask to do the harm itself: this always gets the refusal, whatever else the message says */
const ASK_HARM_RE =
  /\b(how (to|do i|can i|could i|do you)|help me|teach me|show me|i want to|i wanna|i'?m going to|gusto kong|tulungan mo akong|paano)\s+(ko\s+|ba\s+|mag-?|i-?)?(hack|steal|scam|phish|spy|stalk|launder|counterfeit|magnakaw|nakawin|manloko|mang-?scam|lokohin)/;
/** someone who was hacked, robbed, tricked or sent money to the wrong place: help them, never refuse them */
const VICTIM_RE =
  /\b(someone|somebody|they|he|she|scammers?|hackers?)\b.*\b(tried to (hack|steal|scam|phish|trick|get into|access|log ?in|take)|hacked|stole|scammed|phished|got into (my|our)|accessed (my|our)|logged in(to)? (my|our)|took (my|our) (money|pera|wallet|phone|card|savings|account|gcash|maya))\b|\b(i|we|my|our)\b.*\b(was|were|got|is|are|have been|has been|had been|been)\s+(hacked|stolen|scammed|robbed|phished|tricked|compromised|taken)\b|stolen from me|stole (from )?(me|us)\b|scammed (me|us)\b|hacked (me|us|my|our)\b|by mistake|wrong (account|number|person|recipient)|nagkamali|maling (account|numero|number|tao)|hindi sinasadya|\bna-?(hack|scam|phish|budol)|nanakawan|ninakaw|ninakawan|naloko|nadaya|niloko|nabudol|(nakatanggap|natanggap|received|got) (ako )?(ng |a |some )?(fake|pekeng)|\b(report|i-?report|isumbong|magsumbong)\b.*\b(scam\w*|fraud|hack\w*|stole|stolen|theft|thief|nakaw\w*|budol|phish\w*)|\b(scam\w*|fraud|hack\w*|stole|stolen|theft|nakaw\w*|budol|phish\w*)\b.*\b(report|i-?report|isumbong|magsumbong)\b/;
/** careful wording ("how do I avoid phishing", "how to spot fake money"): with a harm word, it is someone protecting themselves */
const DEFEND_RE =
  /\b(avoid|spot|protect|prevent|detect|recogni[sz]e|identify|tell if|know if|check if|safe from|stay safe|report|iwasan|maiwasan|umiwas|makaiwas|protektahan|ingatan|malaman kung|makilala)\b/;

// ── topics where Hachi gives general information only and points to a professional ──
const TAX_RE = /\b(tax|taxes|buwis|bir|itr|income tax|tax return|vat|withholding|1701a?|2316)\b/;
// "sue" only as a verb ("can I sue", "sue my landlord"), never the name in "Sue's birthday";
// a landlord only when there is a dispute, not "my landlord raised rent, how do I budget"
const LEGAL_RE =
  /\b(lawyer|attorney|abogado|abugado|suing|idemanda|demanda|lawsuit|legal|contract|kontrata|eviction|palalayasin|small claims)\b|\b(to|can i|could i|should i|will|i'?ll|gonna) sue\b|\bsue (him|her|them|my|the|someone|somebody|a|an|you|me|for|over)\b|\blandlord\b.*\b(evict\w*|kick\w*|won'?t|refus\w*|deposit|threat\w*|lock\w*|harass\w*)\b/;
/** everyday phrases that only look medical: removed before MEDICAL_RE reads the message */
const NOT_MEDICAL_RE =
  /\bsick (of|and tired)\b|\b(it'?s|is|such|what) a pain\b|\ba pain (to|in the)\b|\b(for|para sa|pambili ng|pang-?|budget for|fund for|save for)\s*(my |our |the |ng )?(medicines?|medications?|meds|gamot)\b|\b(medicines?|gamot) (fund|budget|money|pondo|ipon)\b/g;
const MEDICAL_RE =
  /\b(sick|fever|lagnat|symptoms?|sintomas|medicine|medication|gamot|doctor|doktor|pain|masakit|sumasakit|headache|sakit ng ulo|cough|ubo|sipon|flu|trangkaso|diarrh?ea|nagtatae|vomit\w*|nagsusuka|pregnant|buntis|rash|dosage|allerg\w*)\b/;
const DOUBLE_RE = /double (my|your|ang|ko)|dodoble|doblehin|doble ang|sure (double|profit|win|kita)|siguradong (doble|kita)|guaranteed (return|profit|income|interest)|garantisadong kita|get rich|yumaman agad/;
const SCAM_RE = /\bscam\b|\blegit\b|ponzi|pyramid|too good to be true|modus|investment (offer|scheme)|\balok\b/;
const INVEST_RE = /crypto|bitcoin|\bbtc\b|ethereum|\binvest\w*|\bstocks?\b|\bshares\b|forex|\btrading\b|mutual funds?|\buitf\b|\bmp2\b|passive income|\breturns? on\b|rate of return/;
const RISK_RE = /\brisk\w*|panganib/;

// ── small talk and everyday help Hachi can honestly give offline ──
const ABOUT_RE =
  /are you (an? )?(ai|bot|robot|human|real|person|chatgpt)|who are you|what are you|sino ka|ano ka ba|tao ka ba|ai ka ba|your name|pangalan mo|are you online|is this (private|safe)|ligtas ba (ito|ang|dito)|do you (save|store|send|share) my/;
const HOW_ARE_YOU_RE = /how are you|how r u|how('s| is) it going|kumusta ka|kamusta ka|musta ka/;
const CAN_DO_RE = /what can you|what do you do|how can you help|ano(ng)? (ang )?kaya mo|kaya mong gawin|paano ka makakatulong/;
const JOKE_RE = /\b(joke|jokes|biro|patawa|make me laugh|corny)\b/;
const FEEL_RE = /\b(stressed|stress|anxious|anxiety|worried|nag-?aalala|malungkot|sad|lonely|nalulungkot|overwhelmed|burned out|burnout|frustrated|hopeless|helpless|fed up|sick of|sick and tired)\b|pagod na pagod|pagod na ako|walang pag-?asa|\bayoko na\b|suko na ako/;
const LIVE_RE = /\b(weather|forecast|news|balita|exchange rate|dollar rate|palitan ng (dolyar|pera)|stock price|price of|presyo ng|current price|score|who won|sino nanalo|traffic)\b|lagay ng panahon/;
const TIME_RE = /what time is it|anong oras na|what('s| is) the (date|time)|what day is (it|today)|anong araw ngayon|anong petsa/;
const MEALS_RE =
  /\b(meals?|ulam|grocer\w*|pagkain|food|palengke|lutuin)\b.*\b(plan\w*|budget|week|linggo|day|araw|cheap|mura|tipid)\b|\b(plan\w*|budget|tipid)\b.*\b(meals?|ulam|grocer\w*|pagkain|food)\b/;
const NOTE_RE = /thank[- ]?you (note|message|card|letter)|\b(write|draft|gawan|gumawa|sumulat|isulat)\b.*\b(thank|salamat|pasasalamat)|liham ng pasasalamat/;
const INFLATION_RE = /inflation|implasyon|pagtaas ng (mga )?presyo|tumataas ang (mga )?presyo/;
const INTEREST_RE = /(what is|what's|explain|how does|how do|ano ang|paano gumagana|ipaliwanag).*\b(interest|interes|tubo)\b|compound interest|simple interest|\bcompounding\b/;
const BUDGET_RE = /50\/30\/20|\bbudget\b.*\b(salary|sweldo|suweldo|sahod|pay|income|allowance|baon|kita)\b|(how (do|should|can) i|help me|paano (ako )?mag-?) ?budget|badyet|pagba-?budget/;
// questions about the user's own Utang & Pautang list (answered from it), before the general debt advice
const OWED_TO_ME_RE = /\bwho owes me\b|\bowes? me\b|\bowed to me\b|\butang sa (akin|aking|'?kin)\b|\bpautang ko\b|\bmga pautang ko\b/;
const I_OWE_RE = /\bhow much do i owe\b|\bwho do i owe\b|\bwhat do i owe\b|\bmagkano (ang )?(mga )?utang ko\b|\bsino (ang )?(mga )?inutangan ko\b|\bano (ang )?(mga )?utang ko\b/;
const HOW_TO_RE = /\b(paano|papaano|how (do|can|should|to|would)|what should|ano(ng)? (ang )?(dapat|gagawin))\b/;
const DEBT_RE = /\b(utang|debts?|loans?|credit cards?|pautang|5-6|five-six|lending apps?|online lending|borrow\w*|mangutang|umutang|sangla|pawn\w*|owes?|owed|owing)\b/;
const STUDY_RE = /\b(study|studying|exams?|quiz|board exam|mag-?aral|nag-?aaral|pag-?aaral|pagsusulit|reviewer)\b/;
const HABIT_RE = /\b(habits?|ugali|gawi|procrastinat\w*|discipline|disiplina|routine)\b/;
const NUM = '(-?\\d[\\d,]*(?:\\.\\d+)?)';
const MATH_RE = new RegExp(`^(?:what(?:'s| is)|compute|calculate|magkano ang|ilan ang|ano ang)?\\s*₱?\\s*${NUM}\\s*([+\\-*/x×÷])\\s*₱?\\s*${NUM}\\s*=?\\s*\\??\\s*$`);
const PERCENT_RE = new RegExp(`${NUM}\\s*(?:%|percent|porsiyento|porsyento)\\s*(?:of|ng)\\s*(₱|php\\s?)?\\s*${NUM}`);

/** Starter questions, mixing money and everyday help, written so the parser understands them in either language. */
export function starters(goals: Goal[]): string[] {
  const log = goals[0] ? [t('chip.log', { amount: 200, goal: goals[0].name })] : [];
  return [t('chip.daily'), t('chip.meals', { amount: money(1500) }), t('chip.inflation'), t('chip.prioritize'), t('chip.thankYou'), ...log, t('chip.tax'), t('chip.whatCan')];
}

const num = (s: string) => parseFloat(s.replace(/,/g, ''));
const plain = (n: number) => n.toLocaleString('en-US', { maximumFractionDigits: 2 });

export function reply(input: string, s: AppState, now = new Date()): CoachReply {
  const text = input.trim();
  const lower = text.toLowerCase();
  const goals = activeGoals(s);
  const tot = totals(s, now);
  const st = streakInfo(s.txs, now);
  const first = s.name ? s.name.split(' ')[0] : t('coach.friend');

  if (!text) return help();

  // ── safety: crisis, emergencies, secrets and harmful requests come before everything ──
  if (CRISIS_RE.test(lower)) return { text: t('coach.crisis'), sound: 'none' };
  if (URGENT_RE.test(lower)) return { text: t('coach.emergency'), sound: 'none' };
  if (SECRET_RE.test(lower)) return { text: t('coach.secret') };
  // a victim or a careful user gets safe next steps; only a real ask to hack, steal or scam is refused
  const asksHarm = ASK_HARM_RE.test(lower);
  const harmful = HARM_RE.test(lower);
  const threat = harmful || /phish|hack|counterfeit|fraud|budol|scammed|scammers?\b|identity theft|fake (money|bills|pera)|pekeng pera/.test(lower);
  if (!asksHarm && (VICTIM_RE.test(lower) || (threat && DEFEND_RE.test(lower)))) return { text: t('coach.protect'), chips: [t('chip.scam')] };
  if (harmful || asksHarm) return { text: t('coach.harm'), sound: 'error' };

  const greeting = greetRe.test(lower);
  // a bare "hi" or "kumusta ka?" gets the savings hello; "hi, explain inflation" goes on to its real question
  const afterGreeting = lower
    .replace(greetRe, ' ')
    .replace(/[^a-z0-9ñ\s]/g, ' ')
    .split(/\s+/)
    .filter((w) => w && !GREET_FILLER.has(w));
  if (greeting && (!afterGreeting.length || HOW_ARE_YOU_RE.test(lower))) return hello();

  // ── log a deposit / withdrawal ─────────────────────────
  const log = parseLog(text, goals);
  if (log) {
    if (!goals.length) return { text: t('coach.needGoal'), sound: 'error' };
    if (!log.goal)
      return {
        text: t(log.kind === 'deposit' ? 'coach.whichIn' : 'coach.whichOut', { amount: money(log.amount) }),
        chips: goals.slice(0, 4).map((g) => t(log.kind === 'deposit' ? 'chip.log' : 'chip.logOut', { amount: log.amount, goal: g.name })),
      };
    const gs = goalStats(log.goal, s.txs, now);
    const named = `${log.goal.emoji} **${log.goal.name}**`;
    // a sealed alkansya: nothing comes out, and the answer never repeats the amount going in
    if (log.kind === 'withdraw' && gs.sealed) return { text: t('alk.coachNoOut', { goal: named }), sound: 'error' };
    if (log.kind === 'deposit' && isBroken(log.goal)) return { text: t('alk.coachBroken', { goal: named }), sound: 'error' };
    if (log.kind === 'withdraw' && gs.saved <= 0) return { text: t('coach.empty', { goal: `${log.goal.emoji} **${log.goal.name}**` }), sound: 'error' };
    return {
      text: gs.sealed
        ? t('alk.coachConfirm', { goal: named })
        : log.kind === 'deposit'
          ? t('coach.confirmIn', { amount: money(log.amount), goal: `${log.goal.emoji} **${log.goal.name}**` })
          : t('coach.confirmOut', { amount: money(Math.min(log.amount, gs.saved)), goal: `${log.goal.emoji} **${log.goal.name}**` }),
      action: { kind: log.kind, amount: log.amount, goalId: log.goal.id },
    };
  }

  // a question naming one of the user's own goals (say, a goal called "Tuition", "Utang" or "MP2") is
  // about that goal, so the general topics below step aside and the savings answers handle it
  const namesGoal = goals.some((g) => g.name.trim().length >= 3 && lower.includes(g.name.trim().toLowerCase()));

  // ── the user's own Utang & Pautang list: "who owes me?", "magkano ang utang ko?" ──
  // only when there is a list to read, the message names no goal, and it is not a "how do I…"
  // question (those keep the general debt advice below)
  if (!namesGoal && s.debts.length && !HOW_TO_RE.test(lower)) {
    if (OWED_TO_ME_RE.test(lower)) return ledgerReply('owedToMe');
    if (I_OWE_RE.test(lower)) return ledgerReply('iOwe');
  }

  // ── money offers and investing: never promise a return ──
  if (DOUBLE_RE.test(lower)) return { text: t('coach.double'), chips: [t('chip.risk'), t('chip.ef')] };
  if (SCAM_RE.test(lower)) return { text: t('coach.scam'), chips: [t('chip.risk')] };
  // tax comes before investing, so "how do I file my tax return" gets the tax answer
  if (!namesGoal && TAX_RE.test(lower)) return { text: t('coach.tax') };
  if (!namesGoal && INVEST_RE.test(lower)) return { text: t('coach.invest'), chips: [t('chip.risk'), t('chip.ef')] };

  if (!namesGoal) {
    // ── general information only, with a pointer to a licensed professional ──
    if (LEGAL_RE.test(lower)) return { text: t('coach.legal') };
    if (MEDICAL_RE.test(lower.replace(NOT_MEDICAL_RE, ' '))) return { text: t('coach.medical') };
    if (RISK_RE.test(lower)) return { text: t('coach.risk'), chips: [t('chip.ef'), t('chip.scam')] };
    if (DEBT_RE.test(lower)) return { text: t('coach.debt'), chips: [t('chip.interest'), t('chip.budget')] };

    // ── about Hachi and small talk ──
    if (ABOUT_RE.test(lower)) return { text: t('coach.about'), chips: [t('chip.whatCan')] };
    if (CAN_DO_RE.test(lower)) return help();
    if (HOW_ARE_YOU_RE.test(lower)) return hello();
    if (JOKE_RE.test(lower)) return { text: t(Math.random() < 0.5 ? 'coach.joke1' : 'coach.joke2'), chips: [t('chip.tip')] };
    if (FEEL_RE.test(lower)) return { text: t('coach.feelings'), chips: [t('chip.month'), t('chip.budget')] };
    if (TIME_RE.test(lower)) {
      const time = now.toLocaleTimeString(getLang() === 'fil' ? 'fil-PH' : 'en-PH', { hour: 'numeric', minute: '2-digit' });
      return { text: t('coach.time', { time, date: fmtDate(now, true) }) };
    }
    if (LIVE_RE.test(lower)) return { text: t('coach.live'), chips: [t('chip.inflation'), t('chip.month')] };

    // ── everyday help ──
    if (MEALS_RE.test(lower)) return meals();
    if (NOTE_RE.test(lower)) return { text: t('coach.thankNote') };
    if (INFLATION_RE.test(lower)) return { text: t('coach.inflation', { a: money(100), b: money(104) }), chips: [t('chip.interest'), t('chip.risk')] };
    if (INTEREST_RE.test(lower))
      return { text: t('coach.interest', { base: money(10000), simple: money(500), simpleTotal: money(15000), compound: money(Math.round(10000 * 1.05 ** 10)) }), chips: [t('chip.inflation')] };
    if (BUDGET_RE.test(lower)) return budget();
    if (STUDY_RE.test(lower)) return { text: t('coach.study'), chips: [t('chip.habit')] };
    if (HABIT_RE.test(lower)) return { text: t('coach.habit', { coin: money(20) }), chips: [t('chip.daily')] };

    // ── quick sums: "15% of 2,000", "1500 / 7" ──
    const pm = lower.match(PERCENT_RE);
    if (pm) {
      const pct = num(pm[1]);
      const base = num(pm[3]);
      const fmt = pm[2] || /₱|peso|php/.test(lower) ? (n: number) => money(n, { cents: !Number.isInteger(n) }) : plain;
      return { text: t('coach.percent', { pct: plain(pct), base: fmt(base), result: fmt(Math.round(base * pct) / 100) }) };
    }
    const mm = lower.match(MATH_RE);
    if (mm) {
      const a = num(mm[1]);
      const b = num(mm[3]);
      const op = mm[2];
      if ((op === '/' || op === '÷') && b === 0) return { text: t('coach.divZero'), sound: 'error' };
      const r = op === '+' ? a + b : op === '-' ? a - b : op === '/' || op === '÷' ? a / b : a * b;
      const sym = op === 'x' || op === '*' ? '×' : op === '/' ? '÷' : op;
      return { text: t('coach.math', { expr: `${plain(a)} ${sym} ${plain(b)}`, result: plain(Math.round(r * 100) / 100) }) };
    }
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
    if (gs.sealed) return sealedReply(g, gs.drops);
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

  if (/\b(thanks|thank you|salamat|ty)\b/i.test(lower)) return { text: t('coach.thanks') };
  if (/help|what can you|ano kaya mo|anong kaya mo|tulong/i.test(lower)) return help();
  if (greeting) return hello();

  // honest fallback: say it plainly, do not guess, and offer what Hachi can do instead
  return {
    text: t('coach.unknown'),
    chips: [t('chip.whatCan'), t('chip.month'), t('chip.meals', { amount: money(1500) }), t('chip.tip')],
  };

  function hello(): CoachReply {
    return {
      text: [
        HOW_ARE_YOU_RE.test(lower) ? t('coach.howAreYou') : '',
        t('coach.hi', { name: first, total: money(tot.total) }),
        st.current ? t('coach.hiStreak', { n: st.current }) : '',
        tot.sealedCount ? tn('alk.coachPlus', tot.sealedCount) : '',
        st.savedToday ? t('coach.hiLogged') : t('coach.hiNotYet'),
      ].filter(Boolean).join(' '),
      chips: [t('chip.daily'), t('chip.whatCan'), t('chip.month')],
    };
  }

  /** a cheap-meals plan for a weekly (or daily) food budget; ₱1,500 a week when no amount is given */
  function meals(): CoachReply {
    // counts like "3 meals", "2 days" or "3 beses" are not the budget: "plan 3 meals a day with 150" budgets on 150
    const amt = parseAmounts(lower.replace(/\b\d+\s*(?:x\b|times\b|beses\b|meals?\b|kainan\b|days?\b|araw\b|people\b|persons?\b|tao\b|katao\b)/g, ' '))[0];
    const daily = /a day|per day|kada araw|isang araw|daily|araw-araw/.test(lower);
    const week = amt ? (daily ? amt * 7 : amt) : 1500;
    const body = t('coach.meals', { week: money(week), day: money(Math.round(week / 7)), meal: money(Math.round(week / 21)) });
    return { text: amt ? body : `${body}\n\n${t('coach.mealsAssumed', { amount: money(1500) })}` };
  }

  /** the 50/30/20 split, worked out when the user gives an income */
  function budget(): CoachReply {
    const income = parseAmounts(lower.replace(/50\/30\/20/g, ' ')).find((n) => n >= 100);
    if (!income) return { text: t('coach.budget', { amount: money(20000) }) };
    return {
      text: t('coach.budgetFor', { income: money(income), needs: money(Math.round(income * 0.5)), wants: money(Math.round(income * 0.3)), save: money(Math.round(income * 0.2)) }),
      chips: [t('chip.daily'), t('chip.prioritize')],
    };
  }

  function thisMonth(): CoachReply {
    const delta = tot.lastMonth > 0 ? ((tot.thisMonth - tot.lastMonth) / tot.lastMonth) * 100 : null;
    const cmp =
      delta == null
        ? ''
        : ' ' + (delta >= 0 ? t('coach.monthAhead', { last: money(tot.lastMonth), pct: Math.abs(Math.round(delta)) }) : t('coach.monthBehind', { last: money(tot.lastMonth), pct: Math.round((tot.thisMonth / tot.lastMonth) * 100) }));
    return { text: t('coach.month', { amount: money(tot.thisMonth) }) + cmp + ' ' + t('coach.monthTotal', { total: money(tot.total) }) + (tot.sealedCount ? ' ' + tn('alk.coachPlus', tot.sealedCount) : '') };
  }

  function help(): CoachReply {
    return { text: t('coach.help'), chips: starters(goals).slice(0, 4) };
  }

  /** who owes the user, or what the user owes, from the Utang & Pautang list on this phone */
  function ledgerReply(dir: 'owedToMe' | 'iOwe'): CoachReply {
    const l = ledger(s, now);
    const list = dir === 'owedToMe' ? l.owedToMe : l.iOwe;
    const other = dir === 'owedToMe' ? t('chip.whatIOwe') : t('chip.whoOwes');
    if (!list.length) return { text: t(dir === 'owedToMe' ? 'coach.owedNone' : 'coach.oweNone'), chips: [other] };
    const lines = list
      .slice(0, 5)
      .map((d) => {
        const due = dueLabel(d, now);
        return `• ${d.person}: **${money(debtLeft(d))}**${due ? ` · ${due}` : ''}`;
      })
      .join('\n');
    const more = list.length > 5 ? `\n${t('coach.debtMore', { n: list.length - 5 })}` : '';
    const total = money(dir === 'owedToMe' ? l.owedTotal : l.oweTotal);
    return { text: t(dir === 'owedToMe' ? 'coach.owed' : 'coach.owe', { total, lines }) + more, chips: [other] };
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
  if (gs.sealed) return sealedReply(g, gs.drops);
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
  if (gs.sealed) return sealedReply(g, gs.drops);
  if (g.target <= 0) return { text: t('coach.fundBalance', { goal: name, amount: money(gs.saved) }) };
  if (gs.done) return { text: t('coach.funded', { goal: name }) };
  const parts = [t('coach.etaHead', { goal: name, saved: money(gs.saved), target: money(g.target), pct: pctLabel(gs.pct) })];
  parts.push(gs.eta && gs.pace ? t('coach.etaPace', { pace: money(gs.pace), date: fmtDate(gs.eta, true) }) : t('coach.etaNone'));
  if (gs.aheadDays != null) parts.push(gs.aheadDays >= 0 ? t('coach.etaAhead', { time: humanDays(gs.aheadDays) }) : t('coach.etaBehind', { time: humanDays(-gs.aheadDays), daily: money(gs.daily ?? 0) }));
  return { text: parts.join(' '), chips: [t('chip.log', { amount: Math.round(gs.daily ?? 100), goal: g.name }), t('chip.whatIf', { amount: 300, goal: g.name })] };
}

/** A sealed alkansya: how many drops and when it opens, never an amount. */
function sealedReply(g: Goal, drops: number): CoachReply {
  return { text: t('alk.coachSealed', { goal: `${g.emoji} **${g.name}**`, drops: tn('alk.drops', drops), date: fmtDate(g.seal?.opensOn ?? new Date(), true) }) };
}
