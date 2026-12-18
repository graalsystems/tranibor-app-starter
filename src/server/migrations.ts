// SPDX-License-Identifier: Apache-2.0
/**
 * The schema, as an ordered list of migrations. Each runs once, in a transaction, at start
 * (`migrate` in db.ts). Never edit one that has shipped: append the next.
 */

export interface Migration {
  id: string;
  sql: string;
}

export const MIGRATIONS: readonly Migration[] = [
  {
    id: "001_notes",
    sql: `
      CREATE TABLE notes (
        id INTEGER PRIMARY KEY,
        title TEXT NOT NULL CHECK (length(title) BETWEEN 1 AND 200),
        body TEXT NOT NULL DEFAULT '' CHECK (length(body) <= 5000),
        author TEXT NOT NULL,
        created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
      );
    `,
  },
];
