// Keep setup out of the critical path. The Account dialog can report an
// interrupted first download independently of the user's data sync.
export const offline = $state({ status: '' });

export function prepareOffline() {
  if (!('serviceWorker' in navigator)) {
    offline.status = 'Offline launch is unavailable in this browser.';
    return;
  }

  const workers = navigator.serviceWorker;
  const ready = () => {
    offline.status = '';
    if (matchMedia('(display-mode: standalone)').matches) {
      void navigator.storage?.persist?.().catch(() => {});
    }
  };
  const failed = () => {
    if (workers.controller) return;
    offline.status = 'Offline setup didn’t finish. Reload while online to retry.';
    window.addEventListener('online', prepareOffline, { once: true });
  };

  if (workers.controller) ready();
  else {
    offline.status = 'Preparing offline access…';
    workers.addEventListener('controllerchange', ready, { once: true });
  }
  void workers.register('/sw.js').then(registration => {
    const worker = registration.installing;
    if (!worker || registration.active) return;
    worker.addEventListener('statechange', () => {
      if (worker.state === 'redundant') failed();
    });
  }).catch(failed);
}
