import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

// Relative base so the built app works inside Capacitor (Android/iOS) and Tauri.
export default defineConfig({
  plugins: [react(), tailwindcss()],
  base: './',
  server: { port: 5173 },
});
