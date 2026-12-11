import { useEffect, useRef, useState, type ReactNode, type PointerEvent } from 'react';
import { cx, tap } from './ui';
import { Icon } from './Icon';
import { t } from '../lib/i18n';

/**
 * Bottom sheet: a white panel with 28px top corners and a small handle. With a title it shows a
 * header row: the title on the left, optional extra actions, and a round close button. It opens and
 * closes instantly; dragging the handle down past a threshold closes it.
 */
export function Sheet({ open, onClose, children, title, actions, className }: { open: boolean; onClose: () => void; children: ReactNode; title?: ReactNode; actions?: ReactNode; className?: string }) {
  const [drag, setDrag] = useState(0);
  const startY = useRef<number | null>(null);

  useEffect(() => {
    if (open) setDrag(0);
  }, [open]);

  if (!open) return null;

  const onDown = (e: PointerEvent) => {
    startY.current = e.clientY;
    (e.target as HTMLElement).setPointerCapture?.(e.pointerId);
  };
  const onMove = (e: PointerEvent) => {
    if (startY.current == null) return;
    setDrag(Math.max(0, e.clientY - startY.current));
  };
  const onUp = () => {
    if (startY.current == null) return;
    startY.current = null;
    if (drag > 110) onClose();
    else setDrag(0);
  };

  return (
    <div className="fixed inset-0 z-50 flex flex-col justify-end">
      <div className="absolute inset-0 bg-black/45" onClick={onClose} />
      <div
        role="dialog"
        aria-modal="true"
        className={cx('sheet-tokens relative flex max-h-[94%] flex-col rounded-t-[28px] bg-card text-foreground shadow-lg', className)}
        style={{ transform: drag ? `translateY(${drag}px)` : undefined }}
      >
        <div className="shrink-0 cursor-grab touch-none px-5 pt-3" onPointerDown={onDown} onPointerMove={onMove} onPointerUp={onUp} onPointerCancel={onUp}>
          <div className="mx-auto h-1 w-10 rounded-full bg-input" />
        </div>
        {title && (
          <div className="flex shrink-0 items-center gap-2 px-5 pt-3">
            <div className="min-w-0 flex-1 truncate text-[20px] leading-[26px] font-bold tracking-[-0.02em]">{title}</div>
            {actions}
            <button
              aria-label={t('common.close')}
              onClick={() => {
                tap();
                onClose();
              }}
              className="press icon-btn"
            >
              <Icon name="x" size={18} />
            </button>
          </div>
        )}
        <div className="pb-safe no-scrollbar min-h-0 flex-1 overflow-y-auto px-5 pt-4">{children}</div>
      </div>
    </div>
  );
}
