# Question file format (instructions for an AI)

Write a plain UTF-8 text file (`.txt` or `.md`) in the syntax below. Output only
the file content: no introduction, headings, numbering or closing remarks.

## Structure

```
Subject: Biology
Topic: Cells

[flip]
Q: Which organelle produces most of a cell's ATP?
A: The mitochondrion

[choice]
Q: Which structure is found in plant cells but not in animal cells?
* Cell wall
- Nucleus
- Ribosome
- Mitochondrion
E: Plant cells have a rigid cellulose wall outside the membrane.

[type]
Q: Name the two stages of photosynthesis.
A: Light-dependent reactions
A: Calvin cycle

[blank]
Q: The movement of water across a membrane is called ___.
A: osmosis
```

`Subject:` and `Topic:` must come before the first question. To start another
topic in the same file, write `Topic:` again. After a new `Subject:`, always
write `Topic:` too.

## Question types

| Header     | The learner                          | Requires |
|------------|--------------------------------------|----------|
| `[flip]`   | reveals the answer, grades themself  | `Q:`, `A:` |
| `[choice]` | clicks one option                    | `Q:`, one `* ` line, at least one `- ` line |
| `[type]`   | types an answer, then grades themself | `Q:`, one or more `A:` |
| `[blank]`  | fills a gap, then grades themself    | `Q:` containing `___`, `A:` |

## Lines

| Start    | Meaning |
|----------|---------|
| `Q:`     | question (required) |
| `A:`     | answer; not used in `[choice]` |
| `* `     | the correct option, `[choice]` only, exactly one |
| `- `     | a wrong option, `[choice]` only |
| `E:`     | explanation shown with the answer (optional) |
| `Image:` | `https://` link to a picture (optional) |
| `ID:`    | permanent identifier (optional, see below) |

## Rules

1. Start `Subject:`, `Topic:`, `[...]`, `Q:`, `A:`, `E:`, `Image:`, `ID:`, `* `
   and `- ` at the very beginning of the line.
2. A line with none of these markers continues the line above it. This allows
   multi-line questions, answers and code. Such a continuation must not itself
   begin with a marker; indent it by one space if it would.
3. In `[choice]`, any line beginning `- ` or `* ` is an option, so do not put
   bullet lists in the question.
4. Text is shown as written. Markdown, LaTeX and HTML are not rendered.
5. Do not repeat a question within a topic. Options must all differ.
6. Use only real image links that you were given. Never invent one.

## Writing good questions

- Test one fact or idea per question, and make it understandable on its own.
- Make wrong options plausible and similar in length to the correct one.
- Do not write "all of the above": options are shuffled.
- Keep typed answers short so they are easy to compare.

## Updating questions

Uploading never deletes questions. A question with the same subject, topic and
question text is replaced. If you may reword a question later, give it an `ID:`
(for example `ID: bio-cells-001`) from the start and keep it unchanged. IDs must
be unique across all your files, because progress is tracked by ID.

## JSON (also accepted)

```json
{ "subject": "Biology", "topic": "Cells", "questions": [
  { "id": "bio1", "type": "choice", "q": "…", "options": ["A", "B"], "a": "A", "explain": "…" }
] }
```
