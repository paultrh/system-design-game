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

export const canInstall = (): boolean => offer !== undefined;

/** An offer can be taken once. The browser makes another if the player says no. */
export function install(): void {
  void offer?.prompt();
  offer = undefined;
}
