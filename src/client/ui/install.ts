/** TypeScript does not know this event. Safari and Firefox do not have it: there, installing is in a menu. */
interface InstallOffer extends Event {
  prompt(): Promise<unknown>;
}

let offer: InstallOffer | undefined;

/** The browser makes its offer once, maybe before the home page is there to show it. */
export function rememberInstallOffer(): void {
  window.addEventListener('beforeinstallprompt', (event) => {
    event.preventDefault();
    offer = event as InstallOffer;
  });
  window.addEventListener('appinstalled', () => (offer = undefined));
}

/** TypeScript does not know this property of Safari. */
const { standalone } = navigator as Navigator & { standalone?: boolean };

/** Was the game opened from its own icon? */
export const isInstalled = (): boolean =>
  standalone === true || matchMedia('(display-mode: standalone)').matches;

/** An iPad says that it is a Mac, but no Mac has a touch screen. */
export const IS_APPLE_TOUCH =
  /iPhone|iPad|iPod/.test(navigator.userAgent) ||
  (navigator.userAgent.includes('Macintosh') && navigator.maxTouchPoints > 1);

const IS_PHONE = IS_APPLE_TOUCH || /Android/.test(navigator.userAgent);

/** Phones can always do it, if only from a menu. On a computer, the browser has to offer it. */
export const canInstall = (): boolean => !isInstalled() && (offer !== undefined || IS_PHONE);

/** Lets the browser ask. Returns false when it cannot, so that the player has to do it. */
export function install(): boolean {
  if (!offer) return false;
  void offer.prompt();
  // An offer can be taken once. The browser makes another if the player says no.
  offer = undefined;
  return true;
}
