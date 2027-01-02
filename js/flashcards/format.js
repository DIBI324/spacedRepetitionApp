/** Turns question files (text or JSON) into decks. Syntax: QUESTIONS_FORMAT.md */

export const TYPES = { flip: 'Flip card', choice: 'Multiple choice', type: 'Type the answer', blank: 'Fill in the blank' };
const ALIASES = { enter: 'type', 'multiple choice': 'choice', mc: 'choice' };

/** Short stable hash, so re-uploading a question updates it instead of copying it. */
function hash(text) {
  let a = 0x811c9dc5, b = 0x01000193;
  for (let i = 0; i < text.length; i++) {
    const c = text.charCodeAt(i);
    a = Math.imul(a ^ c, 2654435761);
    b = Math.imul(b ^ c, 1597334677);
  }
  return (a >>> 0).toString(36) + (b >>> 0).toString(36);
}

const norm = s => s.trim().replace(/\s+/g, ' ').toLowerCase();
export const deckId = (subject, topic) => 'd' + hash(`${norm(subject)}\n${norm(topic)}`);
const text = v => (typeof v === 'string' || typeof v === 'number' ? String(v).trim() : '');

/** Validates one question. Returns { question } or { error }. */
export function buildQuestion(raw, subject, topic) {
  const type = ALIASES[text(raw.type).toLowerCase()] || text(raw.type).toLowerCase() || 'flip';
  if (!Object.hasOwn(TYPES, type)) return { error: `unknown type "${raw.type}"` };
  const q = text(raw.q);
  if (!q) return { error: 'the question (Q:) is missing' };
  const answers = [raw.a].flat().map(text).filter(Boolean);
  if (!answers.length) {
    return { error: type === 'choice' ? 'mark the correct option with "* "' : 'the answer (A:) is missing' };
  }
  const question = {
    id: text(raw.id) || 'q' + hash(`${norm(subject)}\n${norm(topic)}\n${norm(q)}`),
    type, q, a: answers.length === 1 ? answers[0] : answers,
  };
  if (type === 'choice') {
    const options = (Array.isArray(raw.options) ? raw.options : []).map(text).filter(Boolean);
    if (answers.length !== 1) return { error: 'multiple choice needs exactly one correct option' };
    if (options.length < 2) return { error: 'multiple choice needs at least two options' };
    if (new Set(options).size !== options.length) return { error: 'two options are identical' };
    if (!options.includes(answers[0])) return { error: 'the correct answer is not among the options' };
    question.options = options;
  }
  if (type === 'blank' && !q.includes('___')) return { error: 'a blank question needs ___ in the question' };
  if (text(raw.explain)) question.explain = text(raw.explain);
  if (text(raw.image)) {
    if (!/^https:\/\/\S+$/.test(text(raw.image))) return { error: 'the image must be an https:// link' };
    question.image = text(raw.image);
  }
  if (text(raw.alt)) question.alt = text(raw.alt);
  return { question };
}

function collector() {
  const decks = new Map();
  const errors = [];
  const seen = new Set();
  return {
    errors,
    add(raw, subject, topic, where) {
      if (!subject || !topic) return errors.push(`${where}: Topic and Deck must come first`);
      const { question, error } = buildQuestion(raw, subject, topic);
      if (error) return errors.push(`${where}: ${error}`);
      const id = deckId(subject, topic);
      if (seen.has(`${id} ${question.id}`)) return errors.push(`${where}: this question appears twice`);
      seen.add(`${id} ${question.id}`);
      if (!decks.has(id)) decks.set(id, { id, subject, topic, questions: [] });
      decks.get(id).questions.push(question);
    },
    result() {
      if (!errors.length && !decks.size) errors.push('No questions found in this file');
      return { decks: [...decks.values()], errors };
    },
  };
}

function parseJson(source) {
  const out = collector();
  let data;
  try { data = JSON.parse(source); } catch (e) { return { decks: [], errors: [`Broken JSON: ${e.message}`] }; }
  [data].flat().forEach(d => {
    if (!Array.isArray(d?.questions)) return out.errors.push('Each JSON deck needs a "questions" list');
    d.questions.forEach((q, i) => out.add(q || {}, text(d.subject), text(d.topic), `Question ${i + 1}`));
  });
  return out.result();
}

function parseText(source) {
  const out = collector();
  const lines = source.split(/\r?\n/);
  // AI answers are often wrapped in a ``` code fence: drop the outer pair.
  const filled = lines.map((l, i) => (l.trim() ? i : -1)).filter(i => i >= 0);
  const first = filled[0], last = filled.at(-1);
  if (first !== undefined && /^```/.test(lines[first]) && /^```\s*$/.test(lines[last])) {
    lines[first] = lines[last] = '';
  }

  // With Deck: lines, Topic: is the group. Without them, the older Subject:/Topic: pair applies.
  const usesDeck = lines.some(l => /^deck:/i.test(l));
  let subject = '', topic = '', block = null, append = null;
  const flush = () => {
    if (block) out.add(block.raw, subject, topic, `Line ${block.line}`);
    block = append = null;
  };
  const start = (obj, key, value) => {
    obj[key] = value;
    return more => { obj[key] += `\n${more}`; };
  };

  lines.forEach((full, i) => {
    const line = full.trimEnd();
    const where = `Line ${i + 1}`;
    let m;
    if ((m = line.match(/^(subject|topic|deck):(.*)$/i))) {
      flush();
      const key = m[1].toLowerCase();
      if (key === 'subject' || (key === 'topic' && usesDeck)) { subject = m[2].trim(); topic = ''; }
      else topic = m[2].trim();
    } else if ((m = line.match(/^\[([A-Za-z ]+)\]$/))) {
      flush();
      block = { line: i + 1, raw: { type: m[1], a: [], options: [] } };
    } else if (!block) {
      if (line && !line.startsWith('#')) out.errors.push(`${where}: expected [flip], [choice], [type] or [blank]`);
    } else if ((m = line.match(/^(q|a|e|image|id):\s*(.*)$/i))) {
      const key = m[1].toLowerCase();
      if (key === 'a') {
        if (/^(choice|mc|multiple choice)$/i.test(block.raw.type)) {
          out.errors.push(`${where}: in [choice] use "* " and "- " instead of A:`);
        }
        const n = block.raw.a.push(m[2]) - 1;
        append = start(block.raw.a, n, m[2]);
      } else {
        const name = key === 'e' ? 'explain' : key;
        if (block.raw[name] !== undefined) out.errors.push(`${where}: ${m[1]}: appears twice (is a [type] line missing?)`);
        append = start(block.raw, name, m[2]);
      }
    } else if (/^(choice|mc|multiple choice)$/i.test(block.raw.type) && (m = line.match(/^([*-])\s+(.*)$/))) {
      const n = block.raw.options.push(m[2]) - 1;
      append = start(block.raw.options, n, m[2]);
      if (m[1] === '*') {
        const k = block.raw.a.push(m[2]) - 1;
        const both = append;
        append = more => { both(more); block.raw.a[k] += `\n${more}`; };
      }
    } else if (append) append(line);
    else if (line) out.errors.push(`${where}: expected a line starting with Q:`);
  });
  flush();
  return out.result();
}

export function parseFile(source) {
  const clean = source.replace(/^\uFEFF/, '');
  // "[flip]" starts with "[" too, so look for a JSON object or array specifically.
  return /^\s*(\{|\[\s*\{)/.test(clean) ? parseJson(clean) : parseText(clean);
}
