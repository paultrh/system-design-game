/** Fingers, and most likely no keyboard. */
export const TOUCH = matchMedia('(pointer: coarse)').matches;
const PHONE = matchMedia('(max-width: 820px), (max-height: 520px)');
const UPRIGHT = matchMedia('(orientation: portrait)');

/** A small screen on its side: the way in which the game is meant to be held. */
export const isPhoneOnItsSide = (): boolean =>
  matchMedia('(max-height: 520px) and (orientation: landscape)').matches;
export const isPhoneUpright = (): boolean => TOUCH && PHONE.matches && UPRIGHT.matches;

/** TypeScript does not know this part of the API, and Safari does not have it. */
type Lockable = ScreenOrientation & { lock?: (way: 'landscape') => Promise<void> };
export const canTurn = (): boolean =>
  document.fullscreenEnabled && 'lock' in (screen.orientation ?? {});

/** Fills the screen and turns it, on phones that let a page do so. It has to follow a tap. */
export async function fillScreen(): Promise<void> {
  try {
    if (!document.fullscreenElement) await document.documentElement.requestFullscreen();
    await (screen.orientation as Lockable).lock?.('landscape');
  } catch {
    // The player may refuse, and some browsers always do. The game works without.
  }
}

export const leaveFullScreen = (): void => {
  if (document.fullscreenElement) void document.exitFullscreen();
};

export const REDUCED_MOTION = matchMedia('(prefers-reduced-motion: reduce)').matches;
