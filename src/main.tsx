import { createRoot } from 'react-dom/client';
import { registerSW } from 'virtual:pwa-register';
import App from './App.tsx';
import './index.css';

declare global {
  interface Window {
    __applyPwaUpdate?: () => void;
  }
}

if (import.meta.env.DEV && 'serviceWorker' in navigator) {
  navigator.serviceWorker
    .getRegistrations()
    .then((registrations) => {
      for (const reg of registrations) {
        reg.unregister();
      }
    })
    .catch(() => {
      // ignore cleanup failures
    });
} else {
  const updateSW = registerSW({
    immediate: true,
    onNeedRefresh() {
      window.__applyPwaUpdate = () => {
        void updateSW(true);
      };
      window.dispatchEvent(new CustomEvent('interviewlab-sw-update'));
    },
  });
}

createRoot(document.getElementById('root')!).render(<App />);
