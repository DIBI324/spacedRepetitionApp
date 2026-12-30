/**
 * FSRS-5 memory model.
 * Based on the Free Spaced Repetition Scheduler (open-source, DSR model lineage).
 * Reference: https://github.com/open-spaced-repetition/awesome-fsrs/wiki/The-Algorithm
 *
 * Estimates stability, difficulty and retrievability. It does NOT decide the
 * calendar day a topic lands on; planner.js does that.
 */
import { daysBetween, addDays } from './dateUtils.js';

export const Rating = { Again: 1, Hard: 2, Good: 3, Easy: 4 };

/** FSRS-5 default parameters (19 weights). */
export const DEFAULT_PARAMS = [
  0.40255, 1.18385, 3.173, 15.69105,
  7.1949, 0.5345,
  1.4604, 0.0046,
  1.54575, 0.1192,
  1.01925, 1.9395, 0.11,
  0.29605, 2.2698, 0.2315,
  2.9898, 0.51655, 0.6621,
];

const DECAY = -0.5;
const FACTOR = 19 / 81;

export const DEFAULT_TARGET_RETENTION = 0.9;

const clamp = (v, min, max) => Math.min(max, Math.max(min, v));

/** R(t, S) = (1 + FACTOR * t / S) ^ DECAY */
export function retrievability(elapsedDays, stability) {
  if (stability <= 0) return 0;
  return Math.pow(1 + FACTOR * (elapsedDays / stability), DECAY);
}

export function initialStability(grade, w = DEFAULT_PARAMS) {
  return w[grade - 1];
}

export function initialDifficulty(grade, w = DEFAULT_PARAMS) {
  return clamp(w[4] - Math.exp(w[5] * (grade - 1)) + 1, 1, 10);
}

export function updateDifficulty(difficulty, grade, w = DEFAULT_PARAMS) {
  const deltaD = -w[6] * (grade - 3);
  const dPrime = difficulty + deltaD * ((10 - difficulty) / 9);
  const d0_4 = w[4] - Math.exp(w[5] * (4 - 1)) + 1;
  return clamp(w[7] * d0_4 + (1 - w[7]) * dPrime, 1, 10);
}

export function stabilityAfterRecall(difficulty, stability, retriev, grade, w = DEFAULT_PARAMS) {
  const hardPenalty = grade === Rating.Hard ? w[15] : 1;
  const easyBonus = grade === Rating.Easy ? w[16] : 1;
  const inner =
    Math.exp(w[8]) *
    (11 - difficulty) *
    Math.pow(stability, -w[9]) *
    (Math.exp(w[10] * (1 - retriev)) - 1) *
    hardPenalty *
    easyBonus;
  return stability * (inner + 1);
}

export function stabilityAfterLapse(difficulty, stability, retriev, w = DEFAULT_PARAMS) {
  return (
    w[11] *
    Math.pow(difficulty, -w[12]) *
    (Math.pow(stability + 1, w[13]) - 1) *
    Math.exp(w[14] * (1 - retriev))
  );
}

export function stabilityAfterSameDay(stability, grade, w = DEFAULT_PARAMS) {
  return stability * Math.exp(w[17] * (grade - 3 + w[18]));
}

/** I(r, S) = (S / FACTOR) * (r^(1/DECAY) - 1) */
export function nextInterval(stability, targetRetention) {
  const interval = (stability / FACTOR) * (Math.pow(targetRetention, 1 / DECAY) - 1);
  return Math.max(1, Math.round(interval));
}

/** Apply a review. Returns { state, idealIntervalDays }. */
export function processReview(state, grade, today, targetRetention = DEFAULT_TARGET_RETENTION, w = DEFAULT_PARAMS) {
  const elapsed = state.lastReview ? Math.max(0, daysBetween(state.lastReview, today)) : 0;
  const isNew = state.reps === 0;

  let newStability;
  let newDifficulty;

  if (isNew) {
    newStability = initialStability(grade, w);
    newDifficulty = initialDifficulty(grade, w);
  } else {
    const retriev = retrievability(elapsed, state.stability);
    newDifficulty = updateDifficulty(state.difficulty, grade, w);

    if (elapsed === 0) {
      newStability = stabilityAfterSameDay(state.stability, grade, w);
    } else if (grade === Rating.Again) {
      // A lapse must never make the memory stronger.
      newStability = Math.min(state.stability, stabilityAfterLapse(state.difficulty, state.stability, retriev, w));
    } else {
      newStability = stabilityAfterRecall(state.difficulty, state.stability, retriev, grade, w);
    }
  }

  newStability = Math.max(0.1, newStability);

  return {
    state: {
      stability: newStability,
      difficulty: newDifficulty,
      lastReview: today,
      reps: state.reps + 1,
      lapses: state.lapses + (grade === Rating.Again ? 1 : 0),
    },
    idealIntervalDays: nextInterval(newStability, targetRetention),
  };
}

export function createInitialMemoryState() {
  return { stability: 0, difficulty: 0, lastReview: null, reps: 0, lapses: 0 };
}

/** Current recall probability. 1.0 for never-reviewed topics. */
export function currentRetrievability(state, today) {
  if (state.reps === 0 || !state.lastReview) return 1.0;
  const elapsed = Math.max(0, daysBetween(state.lastReview, today));
  return retrievability(elapsed, state.stability);
}

/** The date FSRS says retrieval would be ideal, ignoring workload. */
export function idealDueDate(state, today, targetRetention) {
  if (state.reps === 0 || !state.lastReview) return today;
  const interval = nextInterval(state.stability, targetRetention);
  return addDays(state.lastReview, interval);
}
