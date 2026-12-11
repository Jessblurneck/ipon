import { t, type Key } from '../lib/i18n';
import { Icon, type IconName } from './Icon';
import { cx, tap } from './ui';

/**
 * Where a pocket's money is actually kept (an e-wallet, a bank, cash, an alkansya).
 *
 * Icons: a square app-icon image per provider lives in src/assets/places/, named by id
 * (gcash.png, bpi.png, ...), and shows full-bleed in a rounded tile. A provider without an image
 * gets an app-icon style tile in its colour with a lettered monogram.
 */
export type PlaceGroup = 'ewallet' | 'bank' | 'cash';
export type Place = { id: string; group: PlaceGroup; name?: string; key?: Key; mark?: string; icon?: IconName; color: string; ink?: string };

export const PLACES: Place[] = [
  { id: 'gcash', group: 'ewallet', name: 'GCash', mark: 'G', color: '#0A5BFF' },
  { id: 'maya', group: 'ewallet', name: 'Maya', mark: 'M', color: '#111111', ink: '#3EE58F' },
  { id: 'gotyme', group: 'ewallet', name: 'GoTyme', mark: 'GT', color: '#00A3AD' },
  { id: 'seabank', group: 'ewallet', name: 'SeaBank', mark: 'S', color: '#F56A00' },
  { id: 'bpi', group: 'bank', name: 'BPI', mark: 'BPI', color: '#B11B21' },
  { id: 'bdo', group: 'bank', name: 'BDO', mark: 'BDO', color: '#00337F', ink: '#FFC20E' },
  { id: 'unionbank', group: 'bank', name: 'UnionBank', mark: 'UB', color: '#E8610F' },
  { id: 'landbank', group: 'bank', name: 'Landbank', mark: 'LB', color: '#00843D', ink: '#FFD200' },
  { id: 'cash', group: 'cash', key: 'place.cash', icon: 'wallet', color: '#2E9E55' },
  { id: 'piggy', group: 'cash', key: 'place.piggy', icon: 'piggy', color: '#D98A00' },
];

// Official logo files added to src/assets/places/, keyed by place id (empty until files are added).
const LOGOS: Record<string, string> = Object.fromEntries(
  Object.entries(import.meta.glob<string>('../assets/places/*.{svg,png,webp,jpg}', { eager: true, import: 'default' })).map(([path, url]) => [
    path
      .split('/')
      .pop()!
      .replace(/\.[^.]+$/, ''),
    url,
  ]),
);

export const placeById = (id?: string) => PLACES.find((p) => p.id === id);
export const placeName = (p: Place) => (p.key ? t(p.key) : p.name ?? '');

/** The provider's app icon image when one is in src/assets/places/, otherwise an app-icon style monogram tile. */
export function PlaceBadge({ place, size = 30, className }: { place: Place; size?: number; className?: string }) {
  const logo = LOGOS[place.id];
  const radius = Math.round(size * 0.28);
  if (logo)
    return (
      <span className={cx('block shrink-0 overflow-hidden ring-1 ring-white/70', className)} style={{ width: size, height: size, borderRadius: radius }} aria-hidden="true">
        <img src={logo} alt="" className="h-full w-full object-cover" draggable={false} />
      </span>
    );
  const len = place.mark?.length ?? 1;
  return (
    <span
      className={cx('relative grid shrink-0 place-items-center overflow-hidden leading-none font-black tracking-[-0.03em] ring-1 ring-white/70', className)}
      style={{
        width: size,
        height: size,
        borderRadius: radius,
        color: place.ink ?? '#fff',
        fontSize: size * (len >= 3 ? 0.32 : len === 2 ? 0.42 : 0.6),
        background: `linear-gradient(160deg, color-mix(in srgb, ${place.color} 80%, #fff) 0%, ${place.color} 55%, color-mix(in srgb, ${place.color} 85%, #000) 100%)`,
      }}
      aria-hidden="true"
    >
      <span className="pointer-events-none absolute inset-x-0 top-0 h-1/2 bg-white/15" />
      <span className="relative">{place.icon ? <Icon name={place.icon} size={size * 0.58} stroke={2.3} /> : place.mark}</span>
    </span>
  );
}

/** Horizontal chip picker for "Kept in", with a "Not set" option. */
export function PlacePicker({ value, onChange }: { value?: string; onChange: (id: string | undefined) => void }) {
  return (
    <div>
      <p className="eyebrow mb-2">{t('wallet.keptIn')}</p>
      <div className="no-scrollbar -mx-5 flex gap-2 overflow-x-auto px-5 pb-1">
        <button
          onClick={() => {
            tap();
            onChange(undefined);
          }}
          className={cx('press pill', !value ? 'pill-on' : 'text-muted-foreground hover:bg-muted')}
        >
          {t('wallet.none')}
        </button>
        {PLACES.map((p) => (
          <button
            key={p.id}
            onClick={() => {
              tap();
              onChange(p.id);
            }}
            className={cx('press pill pr-4 pl-1.5', value === p.id ? 'pill-on' : 'hover:bg-muted')}
          >
            <PlaceBadge place={p} size={30} />
            {placeName(p)}
          </button>
        ))}
      </div>
    </div>
  );
}
