import React from 'react';
import ReactDOM from 'react-dom/client';
import { registerSW } from 'virtual:pwa-register';
import App from './App.tsx';
import './index.css';

const updateSW = registerSW({
  immediate: true,
  onOfflineReady() {
    if (import.meta.env.DEV) {
      console.log('Scam Shield is ready for offline use.');
    }
  },
  onNeedRefresh() {
    if (import.meta.env.DEV) {
      console.log('New Scam Shield update available.');
    }
  },
});

void updateSW;

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
);