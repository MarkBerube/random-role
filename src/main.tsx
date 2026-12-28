import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import './styles/theme.css';
import App from './App';
import { PICKER_LOCK_KEY } from './state/storage';

// Automatically refresh open PWA tabs when a newly deployed Service Worker takes over
if (typeof window !== 'undefined' && 'serviceWorker' in navigator) {
  const hadController = Boolean(navigator.serviceWorker.controller);
  let reloadedForUpdate = false;
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (!hadController || reloadedForUpdate) return;
    // Never interrupt while a player is holding the phone in Silent Picker mode
    try {
      if (window.localStorage.getItem(PICKER_LOCK_KEY) === '1') return;
    } catch {
      // ignore storage errors
    }
    reloadedForUpdate = true;
    window.location.reload();
  });

  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') {
      navigator.serviceWorker.getRegistration().then((reg) => reg?.update().catch(() => {})).catch(() => {});
    }
  });
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>
);
