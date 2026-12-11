# IPON — Savings & Goal Planner 🎋

Turn small daily savings into visible progress. Offline-first, no account, no bank connection.

**Stack:** React 19 + TypeScript · Tailwind CSS 4 · Vite · Capacitor 7 (Android / iOS)
Animations, charts, icons, confetti and sounds are hand-built with no extra libraries, so the app is small, fast and works fully offline.

---

## 1. Run it in VS Code (browser preview)

You need **Node.js 20 or newer** (https://nodejs.org).

```bash
cd ipon
npm install
npm run dev
```

Open the URL shown (usually http://localhost:5173). On a desktop it appears inside a phone frame.

**Try it on your real phone:** make sure your phone is on the same Wi-Fi network, then open the `Network:` URL that `npm run dev` prints (for example `http://192.168.1.5:5173`).

> Tip: on the welcome screen, tap **Explore with demo data** to see every feature filled in.
> To start over: Profile (tap your avatar) → **Reset everything**.

## 2. Build the Android app (APK)

Requirements: [Android Studio](https://developer.android.com/studio) (with JDK 21, which it bundles).

```bash
npm run build
npx cap add android        # first time only
npm run android            # builds, syncs and opens Android Studio
```

In Android Studio, press ▶ Run with your phone plugged in (USB debugging on), or use
**Build → Build App Bundle(s) / APK(s) → Build APK(s)**.

Reminders, haptics, the Android back button and CSV/backup sharing all switch to native automatically.

## 3. Build for iPhone (needs a Mac with Xcode)

```bash
npm run build
npx cap add ios            # first time only
npm run ios
```

## 4. App icon & splash (optional)

The app icon is Hachi's head (cut from the mascot art into `src/assets/logo/hachi-head.png`) on a honeycomb tile, laid out in `src/components/Logo.tsx`. Run `npm run icons` to rewrite every Android launcher icon (`android/app/src/main/res/mipmap-*`), the favicons and `apple-touch-icon.png` in `public/`, and the SVG sources plus a 512 px store icon in `scripts/`.


```bash
npm i -D @capacitor/assets
# put a 1024×1024 icon.png in /assets, then:
npx capacitor-assets generate
```

---

## Features

| Area | What it does |
|---|---|
| **Home** | Total ipon (count-up), monthly change, streak, "Today's ipon" mission with one-tap Save, weekly bars, 30-day balance trend, recent activity |
| **Quick save (＋)** | Custom keypad with presets, goal picker, notes, deposit/withdraw. **"Type it" mode** understands plain English & Taglish (`saved 150 for laptop`, `ipon 1.5k ef`, `withdrew 200 from phone`) |
| **Celebration** | A coin drops into Hachi, the progress bar fills, a coin "clink" plays, and confetti fires at the 25/50/75/100% milestones. Hachi gives instant feedback on what each entry did for you |
| **Savings tab** | Goals and Funds side by side. **Goals:** multiple goals with emoji, color, priority, deadline. Daily/weekly/monthly plan, ETA from your real pace, on-track/behind status, milestones, a what-if slider, history with delete, archive |
| **Tracker** | Streak with the last 7 days, heat-map calendar, monthly money in / out / net with a per-pocket breakdown, missed days, no-spend days, backdated entries, full **History** with In/Out and per-pocket filters |
| **Hachi (AI coach)** | Offline chat: "Can I reach ₱50,000 in six months?", "How much should I save every day?", "Which goal should I prioritize?", "How much did I save this month?", what-ifs, tips. It can also log savings from chat |
| **Calculator** | By target date or by contribution, with what-if chips and "Turn this into a goal" |
| **Funds** | Custom pockets (Emergency, Savings, Clothes, Food, Bills, Travel, Health, Gifts or your own) with optional target, money in / out this month, 6-month in-vs-out chart and history. The Emergency fund adds monthly expenses × months covered with a month-block visual |
| **Challenges** | 52-week, 30-day streak, custom; tapping a box logs the deposit to the linked goal. No-spend tracker |
| **Gamification** | XP, 11 levels (Barya Beginner → Ipon Legend), 15 badges with unlock toasts |
| **Settings** | Name, language (English default, Filipino), light/dark/auto theme, currency, daily reminder (local notification), sounds, haptics |
| **Data** | Export CSV, back up / restore JSON, demo data, reset. All data lives on the device (localStorage in the WebView) |

## Project structure

```
src/
  lib/          state, money math, offline coach, badges, native wrappers
    store.ts        app state + actions (persisted locally)
    calc.ts         goal stats, plans, streaks, pace, ETA
    coach.ts        Hachi's offline intent engine + natural-language parser
    feedback.ts     instant feedback after each entry
    achievements.ts badges, XP, levels
    native.ts       Capacitor: haptics, notifications, share, back button
    fx.ts           coin sounds (Web Audio) + canvas confetti
    i18n.ts         t()/tn() translation helpers; strings live in locales/en.ts and locales/fil.ts
  components/   UI kit, mascot, charts, sheets, overlays, tab bar
  screens/      Home, Savings (Goals), Funds, Tracker + History, Coach, Calculator, Challenges, Settings, Onboarding, sheets
```

## Ideas for next steps

- **Cloud sync (optional):** add Supabase and sync `AppState` when online.
- **Cloud AI (optional):** route questions Hachi can't answer to an LLM API, keeping the offline engine as the default.
- **Windows desktop:** wrap `dist/` with Tauri 2 (`npm create tauri-app`, point `frontendDist` to `../dist`).
- **SQLite:** swap `localStorage` in `store.ts` for `@capacitor-community/sqlite` if your history grows very large.

IPON is a savings tracker, not a bank. Users record savings manually.
