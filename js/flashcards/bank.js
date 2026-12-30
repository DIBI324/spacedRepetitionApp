/** Loads questions/index.json and each file it lists, grouped by subject/topic. */

async function get(path) {
  const r = await fetch(path, { cache: 'no-cache' });
  if (!r.ok) throw new Error(`Could not load ${path}`);
  try { return await r.json(); } catch { throw new Error(`Broken JSON in ${path}`); }
}

async function load() {
  const { files } = await get('questions/index.json');
  const docs = await Promise.all(files.map(async file => {
    const data = await get('questions/' + file);
    const folder = 'questions/' + file.slice(0, file.lastIndexOf('/') + 1);
    for (const q of data.questions) if (q.image) q.image = folder + q.image;
    return data;
  }));

  const groups = new Map();
  for (const d of docs) {
    const key = `${d.subject}/${d.topic}`;
    if (!groups.has(key)) groups.set(key, { key, subject: d.subject, topic: d.topic, questions: [] });
    groups.get(key).questions.push(...d.questions);
  }
  return [...groups.values()];
}

let cached = null;

/** Cached on success; a failure is retried on the next visit. */
export function loadBank() {
  cached ??= load().catch(e => { cached = null; throw e; });
  return cached;
}
