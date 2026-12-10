export const DEFAULT_CULL_THRESHOLD = 0.72;

export function getNoulYesProb(answer) {
  if (!answer) return 0;
  if (typeof answer.noul === 'number') return answer.noul;
  if (answer.probabilities && typeof answer.probabilities.yes === 'number') {
    return answer.probabilities.yes;
  }
  if (answer.noul === 'yes' || answer.noul === true) {
    return typeof answer.confidence === 'number' ? answer.confidence : 0.88;
  }
  if (answer.noul === 'no' || answer.noul === false) {
    return typeof answer.confidence === 'number' ? 1 - answer.confidence : 0.12;
  }
  return 0.5;
}

export function assessPhotoCulling(answers, threshold = DEFAULT_CULL_THRESHOLD) {
  const blurProb = getNoulYesProb(answers?.is_unintentionally_blurry);
  const awkwardProb = getNoulYesProb(answers?.has_eyes_closed_or_awkward);
  return { blurProb, awkwardProb, isCulled: blurProb >= threshold || awkwardProb >= threshold };
}
