import type { Answers, Interview } from '../../src/core/interview/types';

/** A candidate who asks, estimates and decides well. */
export function strongAnswers(interview: Interview): Answers {
  return {
    asked: interview.questions.filter((q) => q.value === 2).map((q) => q.id),
    estimates: Object.fromEntries(interview.estimates.map((e) => [e.id, e.answer])),
    slips: 0,
    choices: Object.fromEntries(
      [...interview.decisions, interview.api].map((d) => [
        d.id,
        d.options.find((o) => o.verdict === 'strong')!.id,
      ]),
    ),
  };
}
