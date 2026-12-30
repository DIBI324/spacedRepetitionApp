/**
 * Planning engine: the app's own workload layer, NOT part of FSRS.
 * Decides which calendar day each topic lands on, given daily capacity,
 * urgency, importance, and user-pinned dates. Deterministic.
 */
import { currentRetrievability, idealDueDate } from './fsrs.js';
import { addDays, daysBetween, todayStr, isBefore, parseDate } from './dateUtils.js';

export const DEFAULT_SETTINGS = {
  dailyTarget: 8,
  targetRetention: 0.9,
  unavailableDays: [],
};

const IMP_LABELS = ['', 'Low', 'Below average', 'Average', 'High', 'Critical'];

export function generateId() {
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 9);
}

function urgencyScore(topic, today, targetRetention) {
  if (topic.memory.reps === 0) return 50;
  const r = currentRetrievability(topic.memory, today);
  const rUrgency = (1 - r) * 100;
  const ideal = idealDueDate(topic.memory, today, targetRetention);
  const overdue = daysBetween(ideal, today);
  return rUrgency + Math.max(0, overdue) * 2;
}

function priorityScore(topic, today, targetRetention) {
  const multiplier = 0.8 + (topic.importance - 1) * 0.1;
  return urgencyScore(topic, today, targetRetention) * multiplier;
}

function isDateAvailable(date, today, settings) {
  if (isBefore(date, today)) return false;
  return !settings.unavailableDays.includes(parseDate(date).getDay());
}

function findNextAvailableDate(startDate, today, schedule, settings, doneToday) {
  let date = startDate;
  for (let i = 0; i < 365; i++) {
    const count = (schedule.get(date)?.length ?? 0) + (date === today ? doneToday : 0);
    if (isDateAvailable(date, today, settings) && count < settings.dailyTarget) return date;
    date = addDays(date, 1);
  }
  return startDate; // fallback: overloaded
}

function explain(topic, ideal, assigned, today) {
  const imp = IMP_LABELS[topic.importance];

  if (topic.memory.reps === 0) {
    return assigned === today
      ? `New topic scheduled for today. Priority: ${imp} importance.`
      : `New topic scheduled for ${assigned} to balance today's workload. Priority: ${imp} importance.`;
  }

  const rPct = Math.round(currentRetrievability(topic.memory, today) * 100);
  if (assigned === ideal) {
    return `Scheduled for ${assigned} — ideal retrieval time. Retrievability: ${rPct}%. ${imp} importance.`;
  }
  if (isBefore(ideal, assigned)) {
    return `Moved from ideal date ${ideal} to ${assigned} (${daysBetween(ideal, assigned)}d later) to avoid overloading ${ideal}. Retrievability: ${rPct}%. ${imp} importance.`;
  }
  return `Scheduled for ${assigned}. Retrievability: ${rPct}%. ${imp} importance.`;
}

/**
 * Compute the full schedule.
 * 1. Place pinned topics on their dates (immovable).
 * 2. Sort the rest by priority (urgency × importance).
 * 3. Greedily assign each to the earliest open day on or after its ideal date.
 * 4. Build per-day lists, explanations, and an overload recommendation.
 */
export function planSchedule(topics, settings, today = todayStr()) {
  const copies = topics.map((t) => ({ ...t }));
  const schedule = new Map();
  const explanations = new Map();

  const pinned = copies.filter((t) => t.pinned && t.scheduledDate);
  const auto = copies.filter((t) => !t.pinned || !t.scheduledDate);

  for (const topic of pinned) {
    const date = isBefore(topic.scheduledDate, today) ? today : topic.scheduledDate;
    topic.scheduledDate = date; // missed pins roll over to today
    if (!schedule.has(date)) schedule.set(date, []);
    schedule.get(date).push(topic);
    explanations.set(topic.id, `Manually scheduled for ${date}. The planner will not move this topic.`);
  }

  // Reviews already finished today use up today's capacity.
  const doneToday = copies.filter((t) => t.memory.lastReview === today).length;

  const scored = auto
    .map((topic) => ({
      topic,
      ideal: topic.memory.reps === 0 ? today : idealDueDate(topic.memory, today, settings.targetRetention),
      priority: priorityScore(topic, today, settings.targetRetention),
    }))
    .sort((a, b) => b.priority - a.priority);

  for (const { topic, ideal } of scored) {
    const start = isBefore(ideal, today) ? today : ideal;
    const assigned = findNextAvailableDate(start, today, schedule, settings, doneToday);
    if (!schedule.has(assigned)) schedule.set(assigned, []);
    schedule.get(assigned).push(topic);
    explanations.set(topic.id, explain(topic, ideal, assigned, today));
    topic.scheduledDate = assigned;
  }

  const todayTopics = schedule.get(today) ?? [];

  // Offer to pull the most urgent postponed topic into a full day.
  let recommendation = null;
  if (todayTopics.length + doneToday >= settings.dailyTarget && isDateAvailable(today, today, settings)) {
    const soon = [1, 2, 3].map((n) => addDays(today, n));
    const [best] = scored.filter(({ topic, ideal, priority }) =>
      soon.includes(topic.scheduledDate) && !isBefore(today, ideal) && priority > 50);
    if (best) {
      recommendation = {
        topicId: best.topic.id,
        recommendedCount: todayTopics.length + doneToday + 1,
        normalTarget: settings.dailyTarget,
        reason: `"${best.topic.name}" is due but was pushed to ${best.topic.scheduledDate}. Add it to today?`,
      };
    }
  }

  const upcoming = [];
  for (let i = 1; i <= 7; i++) {
    const date = addDays(today, i);
    const list = schedule.get(date) ?? [];
    upcoming.push({
      date,
      topics: list,
      count: list.length,
      isOverloaded: list.length > settings.dailyTarget,
      isUnavailable: settings.unavailableDays.includes(parseDate(date).getDay()),
    });
  }

  return { byDate: schedule, todayTopics, recommendation, upcoming, explanations };
}

/** Topics technically due (ideal date reached). Informational only. */
export function countDueTopics(topics, today, targetRetention) {
  return topics.filter((t) => {
    if (t.memory.reps === 0) return true;
    return !isBefore(today, idealDueDate(t.memory, today, targetRetention));
  }).length;
}
