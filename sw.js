
'use strict';

const CACHE = 'nutritrace-v9-1-0-20261130';
// Replaces nutritrace-v7-20261126-v72; immutable source DB caches are preserved.

const CORE = [
  './',
  './index.html',
  './app.js',
  './environment-v73.js',
  './environment-v73.css',
  './percorso-v73.css',
  './food-quality-v73.js',
  './nutritrace-index-client-v90.js',
  './data/derived/nutritrace-index-v90.json',
  './food-quality-v73.css',
  './coach-smart-v735.js',
  './coach-food-resolver-v81.js',
  './coach-client-v81.js',
  './coach-attachments-v81.js',
  './coach-safety-v81.js',
  './coach-v81.css',
  './coach-recipe-v737.js',
  './coach-recipe-targets-v89.js',
  './coach-semantic-v8.js',
  './pantry-v86.js',
  './coach-inventory-v89.js',
  './coach-inventory-client-v89.js',
  './achievements-v86.js',
  './coach-actions-v73.js',
  './coach-actions-v73.css',
  './diary-actions-v73.js',
  './app-actions-v73.js',
  './v73-data-notes.js',
  './demo-data-v73.js',
  './portion-learning-v731.js',

  './aurora-components.js',
  './aurora-v4.css',
  './aurora-v5.css',
  './aurora-v5-surfaces.css',
  './goals-wizard-v5.css',
  './goals-wizard-v5.js',
  './diary-v5.js',
  './aurora-v5.js',
  './nutrition-reference-v5.js',
  './ai-coach.js',
  './ai-coach-chat.js',
  './nutrition-intelligence-v61.js',
  './strategy-v64.js',
  './metabolism-v70.js',
  './planner-v72.js',
  './coach-markdown.js',
  './coach-markdown.css',
  './coach-chat-v3.css',
  './food-lexicon.js',
  './food-search-bridge.js',
  './data/food-lexicon-it-en.json',
  './food-camera.js',
  './barcode-scanner.js',
  './meal-config.js',
'./meal-shortcuts.js',
'./meal-analytics.js',
'./meal-analytics-dashboard.js',
'./meal-diary.js',
'./body-weight.js',
'./weight-calorie-chart.js',
  './hydration-widget.js',
  './ingredient-reconstruction.js',
  './ingredient-auto-audit.js',
  './style.css',
  './label-import.js',
  './label-import-v3.js',
  './label-import-ui-state.js',
  './label-import-ui.js',
  './label-import-ui.css',
  './manifest.webmanifest',
  './icon-user-180.png',
  './icon-user-192.png',
  './icon-user-512.png',
  './config/ui.it.json',
  './config/search-policy.json',
  './config/standard-portions.json',
  './data/master/manifest.json',
  './data/master/index.json',
  './data/master/quality-v73.json'
];

const VENDOR = [
  'https://cdnjs.cloudflare.com/ajax/libs/react/18.3.1/umd/react.production.min.js',
  'https://cdnjs.cloudflare.com/ajax/libs/react-dom/18.3.1/umd/react-dom.production.min.js',
  'https://cdn.sheetjs.com/xlsx-0.18.5/package/dist/xlsx.full.min.js',
  'https://unpkg.com/@zxing/browser@0.2.1'
];


const APP_ASSET = /\/(?:nutritrace-index-client-v90\.js|data\/derived\/nutritrace-index-v90\.json|coach-recipe-targets-v89\.js|coach-inventory(?:-client)?-v89\.js|pantry-v86\.js|coach-(?:food-resolver|client|attachments|safety)-v81\.js|coach-v81\.css|vendor\/pdfjs\/[^?#]+|portion-learning-v731\.js|environment-v73\.(?:js|css)|percorso-v73\.css|food-quality-v73\.(?:js|css)|coach-smart-v735\.js|coach-recipe-v737\.js|coach-semantic-v8\.js|coach-markdown\.js|coach-actions-v73\.(?:js|css)|diary-actions-v73\.js|app-actions-v73\.js|demo-data-v73\.js|v73-data-notes\.js|app\.js|food-camera\.js|barcode-scanner\.js|hydration-widget\.js|ingredient-reconstruction\.js|ingredient-auto-audit\.js|meal-(?:config|shortcuts|analytics|analytics-dashboard|diary)\.js|body-weight\.js|weight-calorie-chart\.js|style\.css|aurora-v[45]\.css|aurora-v5-surfaces\.css|goals-wizard-v5\.(?:js|css)|diary-v5\.js|aurora-v5\.js|nutrition-reference-v5\.js|ai-coach-chat\.js|nutrition-intelligence-v61\.js|strategy-v64\.js|metabolism-v70\.js|planner-v72\.js|aurora-components\.js|index\.html|sw\.js|label-import(?:-v3|-ui-state|-ui)?\.js|label-import-ui\.css)$/;
self.addEventListener('install', event => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE);
    await cache.addAll(CORE);

    await Promise.allSettled(
      VENDOR.map(async url => {
        const response = await fetch(url, { mode: 'no-cors' });
        await cache.put(url, response);
      })
    );

    await self.skipWaiting();
  })());
});

self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    const keys = await caches.keys();

    await Promise.all(
      keys
        .filter(key => key !== CACHE && /^nutritrace-(?:v3-aurora-v4-|v5-|v6-|v7-|v8-|v9-)/.test(key))
        .map(key => caches.delete(key))
    );

    await self.clients.claim();
  })());
});

self.addEventListener('fetch', event => {
  if (event.request.method !== 'GET') return;
  // API responses are live; preserve offline food caches across app upgrades.
  if (new URL(event.request.url).pathname.startsWith('/api/')) return;

  event.respondWith((async () => {
    const url = new URL(event.request.url);
    const sameOrigin = url.origin === self.location.origin;

    const isMaster = sameOrigin &&
      url.pathname.includes('/data/master/');

    const isDerivedIndex = sameOrigin && url.pathname.endsWith('/data/derived/nutritrace-index-v90.json');

    const isAppAsset = sameOrigin &&
      (APP_ASSET.test(url.pathname) ||
       url.pathname.endsWith('/') || event.request.mode==='navigate');

    if (isMaster || isAppAsset) {
      try {
        const response = await fetch(event.request, {
          cache: 'no-store'
        });

        if (response.ok) {
          const copy = response.clone();

          event.waitUntil(
            caches.open(CACHE)
              .then(cache => cache.put(event.request, copy))
              .catch(() => {})
          );
        } else if (isDerivedIndex) {
          // Keep a previously downloaded classification available during a temporary HTTP outage.
          // The client still validates its Master revision and each imported food's original values.
          const cached = await (await caches.open(CACHE)).match(event.request);
          if (cached) return cached;
        }

        return response;
      } catch {
        const currentCache=await caches.open(CACHE);
        const cached = await currentCache.match(event.request) || (isMaster ? await caches.match(event.request) : undefined);
        if (cached) return cached;

        if (event.request.mode === 'navigate') {
          const fallback = await (await caches.open(CACHE)).match('./index.html');
          if (fallback) return fallback;
        }

        return Response.error();
      }
    }

    const currentCache=await caches.open(CACHE);
        const cached = await currentCache.match(event.request) || (isMaster ? await caches.match(event.request) : undefined);
    if (cached) return cached;

    try {
      const response = await fetch(event.request);

      if (response.ok && sameOrigin) {
        const copy = response.clone();

        event.waitUntil(
          caches.open(CACHE)
            .then(cache => cache.put(event.request, copy))
            .catch(() => {})
        );
      }

      return response;
    } catch {
      if (event.request.mode === 'navigate') {
        const fallback = await (await caches.open(CACHE)).match('./index.html');
        if (fallback) return fallback;
      }

      return Response.error();
    }
  })());
});
