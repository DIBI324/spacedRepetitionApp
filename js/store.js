/**
 * Application state. A single object with subscribe/notify, replacing the
 * old React context. Views read with get() and re-render on notify.
 */
import { planSchedule, generateId } from './planner.js';
import { loadData, saveData, initCloudSync, defaultAppData, exportData, importData } from './storage.js';
import { processReview, createInitialMemoryState } from './fsrs.js';
import { todayStr, addDays } from './dateUtils.js';

let data = loadData();

const listeners = new Set();

function notifyAll() {
  listeners.forEach((fn) => fn());
}

function commit(next, notify = true) {
  data = next;
  saveData(data);
  if (notify) notifyAll();
}

export const store = {
  get: () => data,

  subscribe(fn) {
    listeners.add(fn);
    return () => listeners.delete(fn);
  },

  startSync() {
    return initCloudSync((remote) => {
      data = remote;
      notifyAll();
    });
  },

  schedule: (today = todayStr()) => planSchedule(data.topics, data.settings, today),

  // Topics
  addTopic(name, subject, importance, notes = '') {
    const topic = {
      id: generateId(), name, subject, importance,
      memory: createInitialMemoryState(),
      scheduledDate: null, pinned: false, notes, createdAt: todayStr(),
    };
    commit({ ...data, topics: [...data.topics, topic] });
  },

  updateTopic(id, updates) {
    commit({ ...data, topics: data.topics.map((t) => (t.id === id ? { ...t, ...updates } : t)) });
  },

  deleteTopic(id) {
    commit({ ...data, topics: data.topics.filter((t) => t.id !== id) });
  },

  reviewTopic(id, grade) {
    const today = todayStr();
    commit({
      ...data,
      topics: data.topics.map((t) => {
        if (t.id !== id) return t;
        const result = processReview(t.memory, grade, today, data.settings.targetRetention);
        return {
          ...t,
          memory: result.state,
          scheduledDate: addDays(today, result.idealIntervalDays),
          pinned: false,
        };
      }),
    });
  },

  moveTopic(id, date) {
    commit({ ...data, topics: data.topics.map((t) => (t.id === id ? { ...t, scheduledDate: date, pinned: true } : t)) });
  },

  unpinTopic(id) {
    commit({ ...data, topics: data.topics.map((t) => (t.id === id ? { ...t, pinned: false, scheduledDate: null } : t)) });
  },

  // Holiday topics
  addHolidayTopic(name, subject) {
    const ht = {
      id: generateId(), name, subject, completed: false, notes: '',
      createdAt: todayStr(), order: Math.max(-1, ...data.holidayTopics.map((h) => h.order)) + 1,
    };
    commit({ ...data, holidayTopics: [...data.holidayTopics, ht] });
  },

  updateHolidayTopic(id, updates) {
    commit({ ...data, holidayTopics: data.holidayTopics.map((h) => (h.id === id ? { ...h, ...updates } : h)) });
  },

  deleteHolidayTopic(id) {
    commit({ ...data, holidayTopics: data.holidayTopics.filter((h) => h.id !== id) });
  },

  toggleHolidayCompleted(id) {
    commit({ ...data, holidayTopics: data.holidayTopics.map((h) => (h.id === id ? { ...h, completed: !h.completed } : h)) });
  },

  reorderHolidayTopics(id, direction) {
    const sorted = [...data.holidayTopics].sort((a, b) => a.order - b.order);
    const idx = sorted.findIndex((h) => h.id === id);
    if (idx < 0) return;
    const swap = direction === 'up' ? idx - 1 : idx + 1;
    if (swap < 0 || swap >= sorted.length) return;
    [sorted[idx], sorted[swap]] = [sorted[swap], sorted[idx]];
    commit({ ...data, holidayTopics: sorted.map((h, i) => ({ ...h, order: i })) });
  },

  // Settings. notify:false lets sliders update without re-rendering under the cursor.
  updateSettings(updates, { notify = true } = {}) {
    commit({ ...data, settings: { ...data.settings, ...updates } }, notify);
  },

  // Data
  exportBackup() {
    exportData(data);
  },

  async importBackup(file) {
    commit(await importData(file));
  },

  resetAll() {
    commit(defaultAppData());
  },
};