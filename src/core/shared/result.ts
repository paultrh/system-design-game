/** Outcome of a player command. Failures carry a message fit to show the player. */
export type Result = { ok: true } | { ok: false; reason: string };

export const OK: Result = { ok: true };

export function fail(reason: string): Result {
  return { ok: false, reason };
}
