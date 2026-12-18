// SPDX-License-Identifier: Apache-2.0
/** The one table of the example: a note, its author and when it was written. */
import type { Database } from "./db.js";

export interface Note {
  id: number;
  title: string;
  body: string;
  author: string;
  createdAt: string;
}

export const TITLE_MAX = 200;
export const BODY_MAX = 5000;

export interface NewNote {
  title: string;
  body: string;
}

/** The note a request body describes, or the sentence that says why it is not one. */
export function checkedNote(value: unknown): NewNote | string {
  if (typeof value !== "object" || value === null) return "the body is a JSON object";
  const { title, body } = value as Record<string, unknown>;
  if (typeof title !== "string" || !title.trim()) return "`title` is a non-empty text";
  if (title.trim().length > TITLE_MAX) return `\`title\` has at most ${TITLE_MAX} characters`;
  if (body !== undefined && typeof body !== "string") return "`body` is a text";
  if ((body ?? "").length > BODY_MAX) return `\`body\` has at most ${BODY_MAX} characters`;
  return { title: title.trim(), body: body ?? "" };
}

function toNote(row: Record<string, unknown>): Note {
  return {
    id: Number(row.id),
    title: String(row.title),
    body: String(row.body),
    author: String(row.author),
    createdAt: String(row.created_at),
  };
}

export function listNotes(db: Database): Note[] {
  return db
    .prepare("SELECT id, title, body, author, created_at FROM notes ORDER BY id DESC LIMIT 100")
    .all()
    .map(toNote);
}

export function addNote(db: Database, note: NewNote, author: string): Note {
  const row = db
    .prepare("INSERT INTO notes (title, body, author) VALUES (?, ?, ?) RETURNING id, title, body, author, created_at")
    .get(note.title, note.body, author);
  if (row === undefined) throw new Error("the note was not written");
  return toNote(row);
}
