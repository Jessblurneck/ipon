import type { CSSProperties, KeyboardEvent } from 'react';
import type { Goal } from '../lib/types';
import { isAlkansya, isBroken, sealProgress, type GoalStats } from '../lib/calc';
import { money, pctLabel } from '../lib/format';
import { fmtDate } from '../lib/dates';
import { t, tn, type Key } from '../lib/i18n';
import { Icon } from './Icon';
import { EmojiIcon, EmojiText } from './EmojiIcon';
import { PlaceBadge, placeById, placeName } from './Place';
import { AlkansyaJar } from './Alkansya';
import { GoalPhoto, finishLabel } from './GoalBits';
import { cx, tap } from './ui';

export const MASK = '₱ ••••••';

type CardData = {
  name: string;
  emoji: string;
  color: string;
  saved: number;
  target: number;
  pct: number;
  deadline?: string;
  kind: Goal['kind'];
  where?: string;
  /** a sealed alkansya: shown instead of the balance, with its drops and opening day */
  sealed?: { drops: number; opens: string; progress: number };
  /** an alkansya (sealed or broken): the tile shows the jar */
  jar?: 'sealed' | 'broken';
  photo?: string;
};

export const cardData = (g: Goal, st: GoalStats): CardData => ({
  name: g.name,
  emoji: g.emoji,
  color: g.color,
  saved: st.saved,
  target: g.target,
  pct: st.pct,
  deadline: g.deadline,
  kind: g.kind,
  where: g.where,
  sealed: st.sealed ? { drops: st.drops, opens: finishLabel(g, st), progress: sealProgress(g) } : undefined,
  jar: isAlkansya(g) ? (isBroken(g) ? 'broken' : 'sealed') : undefined,
  photo: g.photo,
});

/**
 * Card face per place: a dark brand colour with white text (all pairs pass WCAG AA), or honey with
 * ink text for cash. Unknown or unset places get a neutral ink card.
 */
type Face = { bg: string; fg: string; sub: string; ring: string; chip: string; chipLine: string };
const LIGHT = { fg: '#FFFFFF', ring: 'rgba(255,255,255,0.09)', chip: 'rgba(255,255,255,0.28)', chipLine: 'rgba(255,255,255,0.35)' };
const HONEY: Face = { bg: '#F4B02A', fg: '#17171A', sub: '#4A3500', ring: 'rgba(23,23,26,0.07)', chip: 'rgba(23,23,26,0.22)', chipLine: 'rgba(23,23,26,0.25)' };
const FACES: Record<string, Face> = {
  gcash: { ...LIGHT, bg: '#0B5FE0', sub: '#DCE8FF' },
  gotyme: { ...LIGHT, bg: '#10304F', sub: '#C3D0DD' },
  maya: { ...LIGHT, bg: '#111113', sub: '#BDBDC2' },
  seabank: { ...LIGHT, bg: '#A94300', sub: '#FFE2CC' },
  bpi: { ...LIGHT, bg: '#A3151B', sub: '#FFDCDD' },
  bdo: { ...LIGHT, bg: '#00337F', sub: '#CFDDF5' },
  unionbank: { ...LIGHT, bg: '#8A3A0B', sub: '#FFE0CC' },
  landbank: { ...LIGHT, bg: '#00663A', sub: '#CDEBD9' },
  cash: HONEY,
  piggy: HONEY,
};
const NEUTRAL: Face = { ...LIGHT, bg: '#34343A', sub: '#C9C9CE' };
export const cardFace = (where?: string): Face => (where && FACES[where]) || NEUTRAL;

const luminance = (hex: string) => {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex);
  if (!m) return 1;
  const n = parseInt(m[1], 16);
  return (0.2126 * ((n >> 16) & 255) + 0.7152 * ((n >> 8) & 255) + 0.0722 * (n & 255)) / 255;
};

/**
 * A pocket's bright brand colour for small marks on the dark hero (Home's peeking strips, the
 * Wallet's split bar): the provider's logo colour, or its second brand colour when the logo colour
 * is near-black (Maya), or the pocket's own colour when it has no place.
 */
export function brandColor(g: Pick<Goal, 'where' | 'color'>): string {
  const place = placeById(g.where);
  if (!place) return g.color || '#8E8E93';
  return luminance(place.color) < 0.2 && place.ink ? place.ink : place.color;
}

/** Card height and how much of each card shows when the next one overlaps it. */
export const CARD_H = 156;
export const CARD_PEEK = 64;

/**
 * Account card, drawn like a real payment card: brand colour, the provider logo, name and type on
 * top with the balance, a chip bottom-left, "PHP" bottom-right and a large faint ring. In a stack
 * only the top 64px strip of each card shows, so everything that identifies it sits in that strip.
 */
export function WalletCard({ data, className, style, onClick, onMenu, label, masked = false }: { data: CardData; className?: string; style?: CSSProperties; onClick?: () => void; onMenu?: () => void; label?: string; size?: 'md' | 'lg'; masked?: boolean }) {
  const place = placeById(data.where);
  const face = cardFace(place?.id);
  // like a bank app: the provider (GCash, BPI...) is the title; the pocket and its type underneath
  const title = place ? placeName(place) : data.name;
  const kind = place ? t(`wallet.kind.${place.group}` as Key) : t(data.kind === 'goal' ? 'wallet.goalCard' : 'wallet.fundCard');
  const sub = place ? `${data.name} · ${kind}` : kind;
  const interactive = !!onClick;
  return (
    <div
      role={interactive ? 'button' : undefined}
      tabIndex={interactive ? 0 : undefined}
      aria-label={label}
      onClick={onClick}
      onKeyDown={interactive ? (e: KeyboardEvent) => (e.key === 'Enter' || e.key === ' ') && (e.preventDefault(), onClick?.()) : undefined}
      className={cx('wallet-card relative flex flex-col justify-between overflow-hidden rounded-[24px] p-4 text-left', interactive && 'press cursor-pointer', className)}
      style={{ height: CARD_H, background: face.bg, color: face.fg, ...style }}
    >
      {/* large faint ring, bottom right */}
      <span aria-hidden="true" className="pointer-events-none absolute -right-14 -bottom-[84px] h-[200px] w-[200px] rounded-full" style={{ border: `30px solid ${face.ring}` }} />

      <div className="relative flex h-8 items-center gap-3">
        {place ? (
          <PlaceBadge place={place} size={32} />
        ) : (
          <span className="grid h-8 w-8 shrink-0 place-items-center rounded-[10px]" style={{ background: 'rgba(255,255,255,0.14)' }} aria-hidden="true">
            <EmojiIcon emoji={data.emoji} size={19} />
          </span>
        )}
        <span className="flex min-w-0 flex-1 flex-col">
          <span className="font-display truncate text-[15px] leading-5">
            <EmojiText text={title} />
          </span>
          <span className="truncate text-[12px] leading-4" style={{ color: face.sub }}>
            <EmojiText text={sub} />
          </span>
        </span>
        <span className="num font-display shrink-0 text-[22px] leading-7">{masked ? MASK : money(data.saved)}</span>
        {onMenu && (
          <button
            onClick={(e) => {
              e.stopPropagation();
              tap();
              onMenu();
            }}
            className="press -my-1 -mr-3 grid h-11 w-8 shrink-0 place-items-center rounded-full"
            aria-label={`${t('common.edit')}: ${data.name}`}
          >
            <Icon name="more" size={18} />
          </button>
        )}
      </div>

    </div>
  );
}

/**
 * A money figure with the centavos, when shown, softened to 60% so the whole pesos lead.
 * "₱1,234.50" -> "₱1,234" + ".50".
 */
export function SplitMoney({ text, className }: { text: string; className?: string }) {
  const m = /^(.*?)([.,]\d{1,2})$/.exec(text);
  return (
    <span className={className}>
      {m ? m[1] : text}
      {m && <span className="opacity-60">{m[2]}</span>}
    </span>
  );
}

/**
 * The pocket card in the Wallet's stacked deck: one flat brand colour (honey for cash) with a large
 * faint ring. Top row: the logo (or the pocket's icon) on a white tile, the pocket's name with where
 * it is kept and its type underneath, and two round translucent buttons (add savings, more). Then the
 * balance, large, and at the bottom the progress toward the target with the deadline.
 */
export function DeckWalletCard({ data, onClick, onAdd, onMenu, label, masked = false }: { data: CardData; onClick?: () => void; onAdd?: () => void; onMenu?: () => void; label?: string; masked?: boolean }) {
  const place = placeById(data.where);
  const face = cardFace(place?.id);
  const lightFace = face.fg !== '#FFFFFF';
  const kindWord = t(data.kind === 'goal' ? 'wallet.goalCard' : 'wallet.fundCard');
  const sub = place ? `${placeName(place)} · ${kindWord}` : kindWord;
  const sealed = data.sealed;
  const hasTarget = data.target > 0 || !!sealed;
  const pct = pctLabel(data.pct);
  const progress = sealed ? tn('alk.drops', sealed.drops) : !hasTarget ? t('wallet.noTarget') : masked ? t('wallet.saved', { pct }) : t('wallet.ofTarget', { pct, target: money(data.target) });
  const when = sealed ? sealed.opens : data.deadline ? t('goal.by', { date: fmtDate(data.deadline, true) }) : t(data.kind === 'goal' ? 'goal.noDeadline' : 'wallet.openFund');
  // a sealed alkansya's bar is the time to its opening day, never money
  const barPct = sealed ? sealed.progress : data.pct;
  const interactive = !!onClick;
  const fab = lightFace ? 'rgb(23 23 26 / 0.1)' : 'rgb(255 255 255 / 0.18)';
  return (
    <div
      role={interactive ? 'button' : undefined}
      tabIndex={interactive ? 0 : undefined}
      aria-label={label}
      onClick={onClick}
      onKeyDown={interactive ? (e: KeyboardEvent) => e.target === e.currentTarget && (e.key === 'Enter' || e.key === ' ') && (e.preventDefault(), onClick?.()) : undefined}
      className={cx('wallet-card deck-face relative flex h-full flex-col justify-between overflow-hidden rounded-[22px] pt-4 pr-4 pb-[18px] pl-[18px] text-left', interactive && 'press cursor-pointer')}
      style={{ background: face.bg, color: face.fg }}
    >
      {/* one large faint ring, bottom right, clipped by the card */}
      <span aria-hidden="true" className="pointer-events-none absolute -right-10 -bottom-[70px] h-[190px] w-[190px] rounded-full" style={{ border: `26px solid ${lightFace ? 'rgb(255 255 255 / 0.22)' : 'rgb(255 255 255 / 0.08)'}` }} />

      <div className="relative flex items-center gap-3">
        <span className="grid h-[34px] w-[34px] shrink-0 place-items-center overflow-hidden rounded-[11px] bg-white text-[#17171a]" aria-hidden="true">
          {data.jar ? (
            <AlkansyaJar size={32} state={data.jar} />
          ) : data.photo ? (
            <GoalPhoto src={data.photo} pct={data.pct} blur={5} className="h-full w-full" />
          ) : place ? (
            <PlaceBadge place={place} size={28} />
          ) : (
            <EmojiIcon emoji={data.emoji} size={18} />
          )}
        </span>
        <span className="flex min-w-0 flex-1 flex-col">
          <span className="font-display truncate text-[15px] leading-5">
            <EmojiText text={data.name} />
          </span>
          <span className="truncate text-[12px] leading-4" style={{ color: face.sub }}>
            {sub}
          </span>
        </span>
        <span className="flex shrink-0 gap-2">
          {onAdd && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                tap('medium');
                onAdd();
              }}
              className="deck-fab press"
              style={{ background: fab }}
              aria-label={`${t('save.title')}: ${data.name}`}
            >
              <Icon name="plus" size={18} />
            </button>
          )}
          {onMenu && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                tap();
                onMenu();
              }}
              className="deck-fab press"
              style={{ background: fab }}
              aria-label={`${t('common.edit')}: ${data.name}`}
            >
              <Icon name="more" size={18} />
            </button>
          )}
        </span>
      </div>

      {sealed ? (
        // a sealed alkansya: "Sealed" with a lock where the balance would be (the eye has nothing to hide)
        <span className="font-display relative flex items-center gap-2 truncate text-[30px] leading-[34px]">
          <Icon name="lock" size={22} stroke={2.4} />
          {t('alk.sealed')}
        </span>
      ) : (
        <SplitMoney text={masked ? MASK : money(data.saved)} className="num font-display relative truncate text-[30px] leading-[34px]" />
      )}

      <div className="relative flex flex-col gap-2">
        {hasTarget && (
          <span className="block h-1 overflow-hidden rounded-full" style={{ background: lightFace ? 'rgb(23 23 26 / 0.15)' : 'rgb(255 255 255 / 0.22)' }} aria-hidden="true">
            <span className="block h-full rounded-full" style={{ width: `${Math.min(100, Math.max(0, barPct))}%`, background: lightFace ? '#17171A' : '#FFFFFF' }} />
          </span>
        )}
        <span className="flex justify-between gap-3 text-[12px] leading-4 font-semibold" style={{ color: face.sub }}>
          <span className="num truncate">{progress}</span>
          <span className="shrink-0">{when}</span>
        </span>
      </div>
    </div>
  );
}
