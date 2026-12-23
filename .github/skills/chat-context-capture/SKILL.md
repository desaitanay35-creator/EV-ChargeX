---
name: chat-context-capture
description: Capture useful project and task context from the current conversation into the local, Git-ignored kb/ folder. Use when asked to remember, save, or update chat context.
---

# Chat Context Capture

Maintain a concise, useful local knowledge base for this repository.

## Capture procedure

1. Read `kb/README.md` and `kb/session-context.md` if they exist.
2. Record verified project facts, completed work, important decisions, current state, and actionable follow-ups from the conversation.
3. Add a dated entry to `kb/session-context.md`; preserve earlier entries and avoid duplicating them.
4. Update `kb/README.md` only when the knowledge-base contents or navigation changes.
5. Keep entries factual and distinguish verified facts from assumptions or unresolved issues.
6. Confirm the files are ignored with `git check-ignore`; do not stage, commit, or push knowledge-base content.

## Privacy and accuracy

- Never record passwords, tokens, API keys, connection strings, secret environment values, or other credentials.
- Avoid retaining personal email addresses, account details, payment identifiers, and other unnecessary personal data. Describe the relevant workflow without copying those values.
- Do not infer facts from filenames or claim a task succeeded unless the conversation or repository verifies it.
- Prefer short summaries and relative repository paths. Link to source files when useful, but do not copy large code blocks.
- If an important detail is uncertain, mark it `Not verified` rather than guessing.

## Knowledge-base format

Use dated headings in `kb/session-context.md`. Organize each entry under:

- **Work completed**
- **Verified project context**
- **Decisions and constraints**
- **Open follow-ups**

Keep the notes understandable to a future developer or coding assistant who has not seen the conversation.
