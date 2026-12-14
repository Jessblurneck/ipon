import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { Capacitor } from '@capacitor/core';
import './index.css';
import App from './App';
import { initScreenFit } from './lib/viewport';

// Before the first render: fits the iOS home-screen app to the full screen when its viewport comes
// up short (see src/lib/viewport.ts). Never throws; without it the plain layout is used.
initScreenFit();

// Offline support for the web / home-screen app only. The Android and iOS shells
// already ship every file inside the app, so the service worker must not run there.
if (import.meta.env.PROD && !Capacitor.isNativePlatform() && 'serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('./sw.js', { scope: './' }).catch(() => undefined);
  });
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
