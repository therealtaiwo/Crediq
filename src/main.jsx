import { StrictMode, lazy, Suspense } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.jsx'
import { installGlobalMonitoring } from './services/monitoring.js'

installGlobalMonitoring();

// Recover once when Vite reports a missing lazy-loaded module after deployment.
window.addEventListener('vite:preloadError', (event) => {
  event.preventDefault();
  const key = 'cq_chunk_reload_at';
  const now = Date.now();
  try {
    const previous = Number(sessionStorage.getItem(key) || 0);
    if (now - previous > 30_000) {
      sessionStorage.setItem(key, String(now));
      window.location.reload();
      return;
    }
  } catch {}
  console.error('[CrediQ] Module preload failed; automatic reload was rate-limited.', event.payload);
});

const FounderHQScreen = lazy(() => import('./components/FounderHQScreen.jsx'));
const PartnerPortalScreen = lazy(() => import('./components/PartnerPortalScreen.jsx'));
const LiveTestChallengeScreen = lazy(() => import('./components/LiveTestChallengeScreen.jsx'));
const ParentPayScreen = lazy(() => import('./components/ParentPayScreen.jsx'));
const cleanPathname =
  typeof window !== 'undefined'
    ? window.location.pathname.replace(/\/+$/, '')
    : '';
const urlParams =
  typeof window !== 'undefined'
    ? new URLSearchParams(window.location.search || '')
    : null;
const classTestCode = (urlParams?.get('test') || urlParams?.get('classtest') || '').trim();
const friendChallengeCode = (urlParams?.get('challenge') || '').trim();
const isFounderRoute = cleanPathname === '/founder-hq';
const isPartnerRoute = cleanPathname === '/partner' || cleanPathname === '/partners';
const parentPayMatch = cleanPathname.match(/^\/parent-pay\/([A-Za-z0-9_-]{10,40})$/);
const parentPayToken = parentPayMatch ? parentPayMatch[1] : '';

// Apply saved theme immediately before first paint (zero white flash!)
try {
  const savedMode = localStorage.getItem('cq_theme_mode') || 'light';
  const prefersDark =
    window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches;
  const resolved = savedMode === 'dark' || (savedMode === 'system' && prefersDark) ? 'dark' : 'light';
  document.documentElement.setAttribute('data-theme', resolved);
  const metaTheme = document.querySelector('meta[name="theme-color"]');
  if (metaTheme) metaTheme.setAttribute('content', resolved === 'dark' ? '#071A19' : '#FFFCF3');
} catch {}

createRoot(document.getElementById('root')).render(
  <StrictMode>
    {parentPayToken ? (
      <Suspense fallback={<div style={{ padding: 40, textAlign: 'center', fontFamily: 'Onest, sans-serif', color: '#0B4644' }}>Loading CrediQ Parent Support…</div>}>
        <ParentPayScreen token={parentPayToken} />
      </Suspense>
    ) : isFounderRoute ? (
      <Suspense fallback={<div style={{ padding: 40, textAlign: 'center', fontFamily: 'Onest, sans-serif', color: '#0B4644' }}>Loading…</div>}>
        <FounderHQScreen
          onExit={() => {
            window.location.href = '/';
          }}
        />
      </Suspense>
    ) : isPartnerRoute ? (
      <Suspense fallback={<div style={{ padding: 40, textAlign: 'center', fontFamily: 'Onest, sans-serif', color: '#0B4644' }}>Loading Partner Portal…</div>}>
        <PartnerPortalScreen
          onExit={() => {
            window.location.href = '/';
          }}
        />
      </Suspense>
    ) : classTestCode || friendChallengeCode ? (
      <Suspense fallback={<div style={{ padding: 40, textAlign: 'center', fontFamily: 'Onest, sans-serif', color: '#0B4644' }}>Loading…</div>}>
        <LiveTestChallengeScreen
          code={classTestCode || friendChallengeCode}
          mode={friendChallengeCode ? 'challenge' : 'test'}
          onExitToApp={() => {
            window.location.href = '/';
          }}
        />
      </Suspense>
    ) : (
      <App />
    )}
  </StrictMode>,
)

// Warm all Q mascot poses into browser memory immediately so Q renders in 0ms on every card
try {
  const qPreloadUrls = [
    '/images/q/256/q-neutral.webp',
    '/images/q/256/q-helpful.webp',
    '/images/q/256/q-thinking.webp',
    '/images/q/256/q-attentive.webp',
    '/images/q/256/q-proud.webp',
    '/images/q/256/q-supportive.webp',
    '/images/q/256/q-celebration.webp',
    '/images/q/384/q-helpful.webp',
    '/images/q/384/q-neutral.webp',
  ];
  qPreloadUrls.forEach((src) => {
    const img = new Image();
    img.decoding = 'async';
    img.src = src;
  });
} catch {}

if ('serviceWorker' in navigator) {
  const isLocalDev =
    window.location.hostname === '127.0.0.1' ||
    window.location.hostname === 'localhost';
  if (isLocalDev) {
    navigator.serviceWorker.getRegistrations().then((regs) => {
      regs.forEach((r) => r.unregister());
    });
    if ('caches' in window) {
      caches.keys().then((keys) => keys.forEach((k) => caches.delete(k)));
    }
  } else {
    let refreshing = false;
    navigator.serviceWorker.addEventListener('controllerchange', () => {
      if (refreshing) return;
      refreshing = true;
      window.location.reload();
    });

    window.addEventListener('load', () => {
      navigator.serviceWorker
        .register('/sw.js', { updateViaCache: 'none' })
        .then((reg) => {
          reg.update().catch(() => {});
          document.addEventListener('visibilitychange', () => {
            if (document.visibilityState === 'visible') {
              reg.update().catch(() => {});
            }
          });
        })
        .catch((err) => {
          console.error('Service worker registration failed:', err);
        });
    });
  }
}
