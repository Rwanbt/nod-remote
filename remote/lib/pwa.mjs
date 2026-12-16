export const manifest = {
  name: 'Nod',
  short_name: 'Nod',
  description: 'Votre assistant personnel Nod, depuis votre téléphone.',
  start_url: '/',
  scope: '/',
  display: 'standalone',
  orientation: 'any',
  background_color: '#fafafa',
  theme_color: '#fafafa',
  lang: 'fr',
  icons: [
    { src: '/_nod/icons/icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
    { src: '/_nod/icons/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
    {
      src: '/_nod/icons/icon-maskable-512.png',
      sizes: '512x512',
      type: 'image/png',
      purpose: 'maskable',
    },
  ],
};

export const serviceWorker = `const CACHE = 'nod-shell-v2';
const ASSETS = 'nod-assets-v1';
const SHELL = ['/_nod/icons/icon-192.png', '/_nod/icons/icon-512.png'];

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(CACHE).then((cache) => cache.addAll(SHELL)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((key) => key !== CACHE && key !== ASSETS).map((key) => caches.delete(key))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', (event) => {
  const request = event.request;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  if (url.pathname.startsWith('/_nod/icons/')) {
    event.respondWith(caches.match(request).then((hit) => hit || fetch(request)));
    return;
  }
  if (url.origin === self.location.origin && url.pathname.startsWith('/assets/')) {
    event.respondWith(
      caches.open(ASSETS).then((cache) =>
        cache.match(request).then(
          (hit) =>
            hit ||
            fetch(request).then((response) => {
              if (response.ok) cache.put(request, response.clone());
              return response;
            }),
        ),
      ),
    );
  }
});
`;

export const injection = `<link rel="manifest" href="/_nod/manifest.webmanifest">
<meta name="mobile-web-app-capable" content="yes">
<meta name="apple-mobile-web-app-capable" content="yes">
<meta name="apple-mobile-web-app-title" content="Nod">
<meta name="apple-mobile-web-app-status-bar-style" content="black-translucent">
<script>if('serviceWorker' in navigator){addEventListener('load',function(){navigator.serviceWorker.register('/_nod/sw.js',{scope:'/'}).catch(function(){})})}</script>`;

export function injectIntoHtml(html) {
  if (html.includes('/_nod/manifest.webmanifest')) return html;
  const index = html.search(/<\/head>/i);
  if (index < 0) return `${injection}${html}`;
  return `${html.slice(0, index)}${injection}\n${html.slice(index)}`;
}
