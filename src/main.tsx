import {createRoot} from 'react-dom/client';
import App from './App.tsx';
import './index.css';

// Capture native install prompt as early as possible (before React mounts)
declare global {
  interface Window {
    __dzInstallPrompt?: Event | null;
  }
}

window.addEventListener('beforeinstallprompt', (e) => {
  e.preventDefault();
  window.__dzInstallPrompt = e;
  window.dispatchEvent(new CustomEvent('dz:install-ready'));
});

window.addEventListener('appinstalled', () => {
  window.__dzInstallPrompt = null;
  window.dispatchEvent(new CustomEvent('dz:app-installed'));
});

if ('serviceWorker' in navigator && window.location.protocol.startsWith('http')) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/sw.js').catch(() => {});
  });
}

createRoot(document.getElementById('root')!).render(<App />);
