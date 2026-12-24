const KEY = 'five-nines-reloaded';
/** Twice within this time is not an update: something else is wrong, and a reload does not help. */
const PATIENCE_MS = 60_000;

/**
 * A new version of the game replaces the files of the old one. Whoever still has the old page open would ask for
 * files that are gone, so load the new page instead.
 */
export function reloadAfterUpdate(): void {
  window.addEventListener('vite:preloadError', (event) => {
    if (!navigator.onLine || !isFirstTime()) return;
    event.preventDefault();
    location.reload();
  });
}

function isFirstTime(): boolean {
  try {
    const last = Number(sessionStorage.getItem(KEY) ?? 0);
    sessionStorage.setItem(KEY, String(Date.now()));
    return Date.now() - last > PATIENCE_MS;
  } catch {
    // Without storage there is no telling, and reloading for ever is worse.
    return false;
  }
}
