import { cx } from './ui';
import wave from '../assets/hachi/wave.webp';
import cheer from '../assets/hachi/cheer.webp';
import proud from '../assets/hachi/proud.webp';
import think from '../assets/hachi/think.webp';
import surprised from '../assets/hachi/surprised.webp';
import sad from '../assets/hachi/sad.webp';
import cry from '../assets/hachi/cry.webp';
import determined from '../assets/hachi/determined.webp';
import sleepy from '../assets/hachi/sleepy.webp';

export type HachiMood = 'wave' | 'cheer' | 'proud' | 'think' | 'surprised' | 'sad' | 'cry' | 'determined' | 'sleepy';

/*
 * Hachi is shown as the artist's own pose sprite for each mood (src/assets/hachi/<mood>.webp),
 * as a still image: no idle motion, no blinking, no pose transitions. Every pose shares one
 * 301×360 canvas, so poses line up on the same baseline.
 */
const POSES: Record<HachiMood, string> = { wave, cheer, proud, think, surprised, sad, cry, determined, sleepy };
const RATIO = 301 / 360;

/**
 * Hachi, the savings buddy, in the pose for `mood`. `animate` is accepted for compatibility and
 * ignored: Hachi is always still.
 */
export function Hachi({ mood, size = 120, className }: { mood: HachiMood; size?: number; className?: string; animate?: boolean }) {
  // the wrapper carries the caller's classes; in dark mode a soft honey halo (a radial-gradient layer,
  // no filter) sits behind Hachi so he reads as softly lit (styles: .hachi-glow in index.css)
  return (
    <span className={cx('hachi-wrap pointer-events-none relative inline-grid shrink-0 select-none', className)} aria-hidden="true">
      <span className="hachi-glow" />
      <img
        src={POSES[mood]}
        alt=""
        draggable={false}
        width={Math.round(size * RATIO)}
        height={size}
        className="hachi relative inline-block max-w-none"
        style={{ width: Math.round(size * RATIO), height: size }}
      />
    </span>
  );
}
