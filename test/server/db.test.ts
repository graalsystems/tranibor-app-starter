// SPDX-License-Identifier: Apache-2.0
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { afterEach, describe, expect, it } from "vitest";

import { migrate, openDatabase, ready } from "../../src/server/db.js";
import { addNote, checkedNote, listNotes } from "../../src/server/notes.js";

const dirs: string[] = [];
afterEach(() => {
  for (const dir of dirs.splice(0)) rmSync(dir, { recursive: true, force: true });
});

describe("migrations", () => {
  it("run once, and a restart finds the data", () => {
    const dir = mkdtempSync(join(tmpdir(), "starter-"));
    dirs.push(dir);
    const first = openDatabase(dir);
    expect(migrate(first)).toEqual(["001_notes"]);
    addNote(first, { title: "Order the badges", body: "" }, "Ada");
    first.close();

    const again = openDatabase(dir);
    expect(migrate(again)).toEqual([]);
    expect(listNotes(again).map((n) => n.title)).toEqual(["Order the badges"]);
    expect(ready(again)).toBe(true);
    again.close();
  });

  it("roll back a migration that fails, and record nothing", () => {
    const db = openDatabase(":memory:");
    expect(() => migrate(db, [{ id: "broken", sql: "CREATE TABLE x (id INTEGER); NOT SQL" }])).toThrow();
    expect(db.prepare("SELECT count(*) AS n FROM schema_migrations").get()?.n).toBe(0);
    expect(db.prepare("SELECT name FROM sqlite_master WHERE name = 'x'").get()).toBeUndefined();
  });
});

describe("checkedNote", () => {
  it("says why a body is not a note", () => {
    expect(checkedNote({ title: " " })).toBe("`title` is a non-empty text");
    expect(checkedNote({ title: "a".repeat(201) })).toMatch(/at most 200/);
    expect(checkedNote({ title: "Plan the offsite", body: 3 })).toBe("`body` is a text");
    expect(checkedNote({ title: " Plan the offsite " })).toEqual({ title: "Plan the offsite", body: "" });
  });
});
