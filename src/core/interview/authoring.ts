import { listOf, t } from '../shared/i18n';
import type { ClarifyingQuestion, FollowUp, Option } from './types';

/** Shorthand that keeps the case files readable as text. */

export const strong = (id: string, label: string, reply: string): Option => ({
  id,
  label,
  verdict: 'strong',
  reply,
});
export const fair = (id: string, label: string, reply: string): Option => ({
  id,
  label,
  verdict: 'fair',
  reply,
});
export const weak = (id: string, label: string, reply: string): Option => ({
  id,
  label,
  verdict: 'weak',
  reply,
});

/** A question that changes the design; `missed` is told to those who skipped it. */
export const key = (
  id: string,
  ask: string,
  reply: string,
  missed: string,
): ClarifyingQuestion => ({ id, ask, reply, value: 2, missed });

export const useful = (id: string, ask: string, reply: string): ClarifyingQuestion => ({
  id,
  ask,
  reply,
  value: 1,
});

export const wasted = (id: string, ask: string, reply: string): ClarifyingQuestion => ({
  id,
  ask,
  reply,
  value: 0,
});

/** A deep dive that applies whatever the player built. */
export const deepDive = (
  id: string,
  context: string,
  question: string,
  options: readonly Option[],
): FollowUp => ({ id, context, question, options });

/** Asked when the board contradicts what the player said. */
export const brokenPromise = (
  said: string,
  parts: readonly string[],
  survived: boolean,
): FollowUp => ({
  id: 'promise',
  context: t('You said: “{said}”. Your board has no {parts}.', {
    said,
    parts: listOf(parts, 'or'),
  }),
  // Read again on the scorecard, so it must make sense on its own.
  question: t('Where is the {parts}?', { parts: listOf(parts, 'and') }),
  options: [
    strong(
      'add',
      t('It is missing. I would add it, and explain what it changes'),
      t(
        'Good. Interviewers compare the drawing with the words, and correcting yourself counts in your favour.',
      ),
    ),
    fair(
      'later',
      survived
        ? t('The design held without it, so it can wait for a later version')
        : t('It can wait: something else broke first, and I would fix that before'),
      t(
        'A fair position, if you are the one to bring it up. Your earlier answer then has to change as well.',
      ),
    ),
    weak(
      'implied',
      t('It is implied: everybody knows where it would go in a design like this one'),
      t(
        'Nobody can judge what is not on the board. An interviewer will assume that you forgot it.',
      ),
    ),
  ],
});

/** Mistakes that matter in any design. Asked first, and only when they were made. */
export const COMMON_FOLLOW_UPS: readonly FollowUp[] = [
  {
    id: 'zone',
    when: (r) => r.singleZone.includes('db'),
    context: t(
      'Some of your data sits in one zone only. If that zone loses power, nobody can read or change it.',
    ),
    question: t('How do you keep serving when the zone with your database fails?'),
    options: [
      strong(
        'replica',
        t('A replica in the other zone that can be promoted'),
        t(
          'Yes. Reads continue at once, and writes resume after the promotion. If copies are asynchronous, the last few writes may be lost, so say whether that is acceptable.',
        ),
      ),
      weak(
        'backup',
        t('Restore last night’s backup in the other zone'),
        t(
          'You need backups, but against mistakes. Restoring takes hours, and today’s data is gone.',
        ),
      ),
      fair(
        'cache',
        t('Rely on the cache until the zone is back'),
        t(
          'It hides the outage for popular data only. Everything else fails, and the cache itself lives in a zone.',
        ),
      ),
    ],
  },
  {
    id: 'compute',
    when: (r) =>
      r.zoneLost && (r.singleZone.includes('server') || r.singleZone.includes('gateway')),
    context: t('Everything that answers users runs in the same zone.'),
    question: t('You run enough machines for the peak. Why was that not enough?'),
    options: [
      strong(
        'spread',
        t('They fail together. Spread them, and let the survivors carry the load'),
        t('Exactly. Count capacity after losing a zone, not before.'),
      ),
      weak(
        'bigger',
        t('They should have been bigger, with more headroom for peaks'),
        t('A bigger machine without power is still off.'),
      ),
      fair(
        'restart',
        t('They should restart faster after a failure'),
        t('It helps after a crash. It does nothing while the whole zone is dark.'),
      ),
    ],
  },
];
