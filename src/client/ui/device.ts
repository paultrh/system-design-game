/** Fingers, and most likely no keyboard. */
export const TOUCH = matchMedia('(pointer: coarse)').matches;
export const REDUCED_MOTION = matchMedia('(prefers-reduced-motion: reduce)').matches;
