import { Fragment, type ReactNode } from 'react';
import { ICON_NAMES, Icon, type IconName } from './Icon';

/**
 * Emoji, shown in black and white.
 *
 * Goals, funds and challenges store an emoji string (that is what saved data on a device holds,
 * so it stays as it is). At render time the emoji is swapped for the matching outline icon from
 * the app's icon set. An emoji with no match (for example from an older version of the app) is
 * shown in greyscale, so nothing ever appears in colour or blank.
 *
 * The keys below are every emoji the app has offered in its pickers, templates and demo data.
 */
const EMOJI_ICON: Record<string, IconName> = {
  // goal picker and templates
  '💻': 'laptop',
  '📱': 'phone',
  '✈': 'plane',
  '🏠': 'home',
  '🎓': 'school',
  '🚗': 'car',
  '🛟': 'lifeBuoy',
  '💍': 'gem',
  '🎮': 'gamepad',
  '📷': 'camera',
  '🏍': 'motorbike',
  '🩺': 'health',
  '👶': 'baby',
  '🎁': 'gift',
  '🏖': 'beach',
  '🛋': 'sofa',
  '🎸': 'guitar',
  '🐶': 'dog',
  '💼': 'briefcase',
  '🧳': 'luggage',
  '🎂': 'cake',
  '⛪': 'church',
  '🌱': 'sprout',
  '💰': 'banknote',
  '🎯': 'target',
  // fund picker and templates
  '👕': 'shirt',
  '👟': 'shoes',
  '🍱': 'food',
  '🛒': 'cart',
  '🧾': 'receipt',
  '💡': 'bulb',
  '🚌': 'bus',
  '⛽': 'fuel',
  '💊': 'pill',
  '📚': 'book',
  '☕': 'coffee',
  '💇': 'scissors',
  // challenges
  '📅': 'calendar',
  '🔥': 'flame',
  '✨': 'sparkles',
  // badges and coach markers that older saved chats may still hold
  '🪙': 'coins',
  '⚡': 'zap',
  '👑': 'crown',
  '🌗': 'halfway',
  '🏆': 'trophy',
  '💎': 'gem',
  '🚀': 'rocket',
  '🗺': 'map',
  '🛡': 'shield',
  '🌿': 'leaf',
  '🌅': 'sunrise',
  '✅': 'checkCircle',
  '🟡': 'alertCircle',
  '🔴': 'xCircle',
};

const bare = (e: string) => e.replace(/️/g, '');

/** The outline icon for a stored emoji, if the set has one. */
export const emojiIcon = (emoji?: string): IconName | undefined => (emoji ? EMOJI_ICON[bare(emoji)] : undefined);

/** A stored emoji as an outline icon (or, with no match, the emoji in greyscale). */
export function EmojiIcon({ emoji, size = 20, stroke, className }: { emoji?: string; size?: number; stroke?: number; className?: string }) {
  if (!emoji) return null;
  const name = emojiIcon(emoji);
  if (name) return <Icon name={name} size={size} stroke={stroke} className={className} />;
  return (
    <span aria-hidden="true" className={className} style={{ fontSize: size * 0.9, lineHeight: 1, filter: 'grayscale(1)' }}>
      {emoji}
    </span>
  );
}

// An emoji (with its variation selector, skin tone or ZWJ parts) or an [[iconName]] token.
const PIECE = /(\[\[[A-Za-z]+\]\]|\p{Extended_Pictographic}(?:️|\p{Emoji_Modifier}|‍\p{Extended_Pictographic}️?)*)/u;
const isIconName = (s: string): s is IconName => (ICON_NAMES as string[]).includes(s);

function InlineGlyph({ piece }: { piece: string }) {
  const name = piece.startsWith('[[') ? piece.slice(2, -2) : emojiIcon(piece);
  if (name && isIconName(name)) return <Icon name={name} width="1.15em" height="1.15em" className="inline-block shrink-0 align-[-0.2em]" />;
  if (piece.startsWith('[[')) return null;
  return <span style={{ filter: 'grayscale(1)' }}>{piece}</span>;
}

/**
 * Text that may hold emoji (a goal name with its emoji, a saved chat message, a toast) or an
 * `[[iconName]]` token from the locale files: each one is drawn as an inline outline icon.
 */
export function EmojiText({ text }: { text: string }): ReactNode {
  if (!text) return text;
  const parts = text.split(PIECE);
  if (parts.length === 1) return text;
  return parts.map((p, i) => (i % 2 ? <InlineGlyph key={i} piece={p} /> : p ? <Fragment key={i}>{p}</Fragment> : null));
}
