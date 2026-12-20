import './components/practice/InstallApp';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App';
import './styles/index.css';

document.querySelectorAll('[data-static-seo]').forEach((tag) => tag.remove());
if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  void navigator.serviceWorker
    .register('/sw.js')
    .catch(() => console.warn('Offline reader unavailable'));
}
createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
if(new URLSearchParams(location.search).get('perf')==='1'){
 void import('./utils/performance').then(m=>m.monitor());
}
