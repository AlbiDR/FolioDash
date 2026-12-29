/** The option of a yes-or-no track that Tab reaches. */
const OPTION = 'button[tabindex="0"]';

/** Where a question of yes or no takes the focus. */
export const trackIn = (question: HTMLElement | null | undefined): HTMLElement | null =>
  question?.querySelector<HTMLElement>(`.yes-or-no ${OPTION}`) ?? null;

/** Where the first fund that stops the save is answered: a track without an answer, then an amount, then the track. */
export function firstUnanswered(questions: HTMLElement | null): HTMLElement | null {
  const fund = questions?.querySelector<HTMLElement>('[data-invalid="true"]');
  return (
    fund?.querySelector<HTMLElement>(`.yes-or-no:not(:has([aria-pressed="true"])) ${OPTION}`) ??
    fund?.querySelector<HTMLElement>("input") ??
    trackIn(fund) ??
    questions?.querySelector<HTMLElement>(".review-problem") ??
    null
  );
}
