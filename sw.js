/* AIMB-G2 Pro x Gemini - minimal service worker
 * 목적: 홈 화면 설치(설치 가능 조건) 충족 + 오프라인에서 앱 껍데기 로딩.
 * 버전: 4단계(여행+연속통역+안경 BLE 확인). CACHE 이름을 올리면 설치된 폰에서도 새 껍데기로 갱신된다.
 * Gemini API(generativelanguage.googleapis.com) 요청은 절대 가로채지 않는다.
 */
const CACHE = 'aimb-g2-gemini-v4';
const SHELL = ['./', './index.html', './manifest.json', './icon-192.png', './icon-512.png'];
const PASS_THROUGH_HOSTS = ['generativelanguage.googleapis.com'];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE)
      .then((cache) => cache.addAll(SHELL).catch(() => undefined))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
      .then(() => self.clients.matchAll({ type: 'window' }))
      .then((clients) => {
        // 새 버전이 켜지면 열려 있는 화면을 한 번 새로 고쳐 즉시 반영한다.
        clients.forEach((client) => {
          if (client.url && 'navigate' in client) client.navigate(client.url).catch(() => undefined);
        });
      })
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;

  // API·비GET 요청은 서비스 워커를 그대로 통과시킨다.
  if (req.method !== 'GET') return;
  let url;
  try { url = new URL(req.url); } catch (e) { return; }
  if (url.protocol !== 'http:' && url.protocol !== 'https:') return;
  if (PASS_THROUGH_HOSTS.includes(url.hostname)) return;
  if (url.origin !== self.location.origin) return;

  // 페이지 이동: 네트워크 우선, 실패하면 캐시된 앱 껍데기.
  if (req.mode === 'navigate') {
    event.respondWith(
      fetch(req)
        .then((res) => {
          const copy = res.clone();
          caches.open(CACHE).then((c) => c.put('./index.html', copy)).catch(() => undefined);
          return res;
        })
        .catch(() => caches.match('./index.html').then((r) => r || caches.match('./')))
    );
    return;
  }

  // 정적 자원: 캐시 우선, 없으면 네트워크(받은 것은 저장).
  event.respondWith(
    caches.match(req).then((cached) => cached || fetch(req).then((res) => {
      if (res && res.ok && res.type === 'basic') {
        const copy = res.clone();
        caches.open(CACHE).then((c) => c.put(req, copy)).catch(() => undefined);
      }
      return res;
    }))
  );
});
