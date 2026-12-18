// SPDX-License-Identifier: Apache-2.0
/** The server's API, typed. A 401 means the person is not signed in. */

export interface User {
  sub: string;
  name: string;
  email?: string;
}

export interface Note {
  id: number;
  title: string;
  body: string;
  author: string;
  createdAt: string;
}

export class SignInNeeded extends Error {}

async function json<T>(response: Response): Promise<T> {
  if (response.status === 401) throw new SignInNeeded();
  const body = (await response.json()) as T & { error?: string };
  if (!response.ok) throw new Error(body.error ?? `the server answered ${response.status}`);
  return body;
}

export async function me(): Promise<User> {
  return json<User>(await fetch("/api/me"));
}

export async function notes(): Promise<Note[]> {
  return json<Note[]>(await fetch("/api/notes"));
}

export async function addNote(title: string, body: string): Promise<Note> {
  return json<Note>(
    await fetch("/api/notes", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ title, body }),
    }),
  );
}

export async function signOut(): Promise<void> {
  await fetch("/auth/logout", { method: "POST" });
}
