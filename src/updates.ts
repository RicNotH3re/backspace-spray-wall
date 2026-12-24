// The phone keeps a copy of the site, so it opens at once and with no signal. This swaps
// in a newer version as soon as that can't interrupt anyone.

let newer = false;

/** Call on arriving at the climbs list: a safe moment, with nothing half typed. */
export function switchIfNewer() {
  if (newer) location.reload();
}

export function keepUpToDate() {
  const worker = navigator.serviceWorker;
  if (!worker?.controller) return; // a first visit is always the newest version
  // Someone coming back from Google is in the middle of signing in.
  let busy = new URLSearchParams(location.search).has('code');
  addEventListener('pointerdown', () => { busy = true; }, { once: true, capture: true });
  worker.addEventListener('controllerchange', () => {
    newer = true;
    if (!busy) location.reload();
  });
  // A page left open for days looks for a new version when someone comes back to it.
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) worker.getRegistration().then((r) => r?.update()).catch(() => { /* no signal: next time */ });
  });
}
