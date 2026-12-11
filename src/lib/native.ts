/**
 * Thin wrappers around Capacitor plugins. In the browser (npm run dev) every
 * function degrades gracefully, so the same code runs on web, Android and iOS.
 */
import { t } from './i18n';

type CapWindow = Window & { Capacitor?: { isNativePlatform?: () => boolean; getPlatform?: () => string } };

export const isNative = () => !!(window as CapWindow).Capacitor?.isNativePlatform?.();

export async function haptic(kind: 'light' | 'medium' | 'success' | 'warning' = 'light', enabled = true) {
  if (!enabled) return;
  if (isNative()) {
    try {
      const { Haptics, ImpactStyle, NotificationType } = await import('@capacitor/haptics');
      if (kind === 'success') await Haptics.notification({ type: NotificationType.Success });
      else if (kind === 'warning') await Haptics.notification({ type: NotificationType.Warning });
      else await Haptics.impact({ style: kind === 'medium' ? ImpactStyle.Medium : ImpactStyle.Light });
    } catch {
      /* plugin unavailable */
    }
    return;
  }
  try {
    navigator.vibrate?.(kind === 'success' ? [12, 40, 18] : kind === 'medium' ? 18 : 8);
  } catch {
    /* ignore */
  }
}

const REMINDER_ID = 4201;

export async function scheduleReminder(time: string, name: string): Promise<'scheduled' | 'denied' | 'web'> {
  const [hour, minute] = time.split(':').map(Number);
  if (!isNative()) {
    try {
      if ('Notification' in window && Notification.permission === 'default') await Notification.requestPermission();
    } catch {
      /* ignore */
    }
    return 'web';
  }
  try {
    const { LocalNotifications } = await import('@capacitor/local-notifications');
    let perm = await LocalNotifications.checkPermissions();
    if (perm.display !== 'granted') perm = await LocalNotifications.requestPermissions();
    if (perm.display !== 'granted') return 'denied';
    await LocalNotifications.cancel({ notifications: [{ id: REMINDER_ID }] });
    const lines = [t('reminder.1', { name: name || t('reminder.there') }), t('reminder.2'), t('reminder.3')];
    await LocalNotifications.schedule({
      notifications: [
        {
          id: REMINDER_ID,
          title: 'IPON',
          body: lines[Math.floor(Math.random() * lines.length)],
          schedule: { on: { hour, minute }, allowWhileIdle: true },
        },
      ],
    });
    return 'scheduled';
  } catch {
    return 'denied';
  }
}

export async function cancelReminder() {
  if (!isNative()) return;
  try {
    const { LocalNotifications } = await import('@capacitor/local-notifications');
    await LocalNotifications.cancel({ notifications: [{ id: REMINDER_ID }] });
  } catch {
    /* ignore */
  }
}

/** Save/share a text file. Web: download. Native: write to cache, open the share sheet. */
export async function saveFile(filename: string, content: string, mime: string) {
  if (isNative()) {
    try {
      const { Filesystem, Directory, Encoding } = await import('@capacitor/filesystem');
      const { Share } = await import('@capacitor/share');
      const res = await Filesystem.writeFile({ path: filename, data: content, directory: Directory.Cache, encoding: Encoding.UTF8 });
      await Share.share({ title: filename, url: res.uri });
      return;
    } catch {
      /* fall through to web download */
    }
  }
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/** Android hardware back button */
export async function onBackButton(handler: () => boolean) {
  if (!isNative()) return () => {};
  try {
    const { App } = await import('@capacitor/app');
    const sub = await App.addListener('backButton', () => {
      if (!handler()) App.exitApp();
    });
    return () => sub.remove();
  } catch {
    return () => {};
  }
}

/** Share a short text. Native: the share sheet. Web: the Web Share API, else copy to the clipboard. */
export async function shareText(title: string, text: string): Promise<'shared' | 'copied' | 'failed'> {
  if (isNative()) {
    try {
      const { Share } = await import('@capacitor/share');
      await Share.share({ title, text });
      return 'shared';
    } catch {
      /* fall through */
    }
  }
  if (navigator.share) {
    try {
      await navigator.share({ title, text });
      return 'shared';
    } catch {
      return 'failed';
    }
  }
  try {
    await navigator.clipboard.writeText(text);
    return 'copied';
  } catch {
    return 'failed';
  }
}
