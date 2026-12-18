// SPDX-License-Identifier: Apache-2.0
import * as oidc from "openid-client";
import { describe, expect, it } from "vitest";

import { createApp } from "../../src/server/app.js";
import { loadConfig } from "../../src/server/config.js";
import { migrate, openDatabase } from "../../src/server/db.js";

function local() {
  const db = openDatabase(":memory:");
  migrate(db);
  return { app: createApp(loadConfig({ AUTH_MODE: "none" }), db), db };
}

function withOidc() {
  const db = openDatabase(":memory:");
  migrate(db);
  const config = loadConfig({
    APP_URL: "https://notes.example.org",
    SESSION_SECRET: "s".repeat(40),
    OIDC_ISSUER: "https://id.example.org",
    OIDC_CLIENT_ID: "notes",
  });
  // The issuer's metadata as its discovery document would give it: no network in a test.
  const issuer = new oidc.Configuration(
    {
      issuer: "https://id.example.org",
      authorization_endpoint: "https://id.example.org/authorize",
      token_endpoint: "https://id.example.org/token",
    },
    "notes",
    undefined,
    oidc.None(),
  );
  return createApp(config, db, issuer);
}

describe("probes", () => {
  it("answer liveness and readiness", async () => {
    const { app, db } = local();
    expect((await app.request("/healthz")).status).toBe(200);
    expect(await (await app.request("/readyz")).json()).toEqual({ status: "ready" });
    db.close();
    expect((await app.request("/readyz")).status).toBe(503);
  });
});

describe("notes", () => {
  it("are written and listed by the signed-in person", async () => {
    const { app } = local();
    const created = await app.request("/api/notes", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ title: "Book the meeting room", body: "Thursday, ten o'clock" }),
    });
    expect(created.status).toBe(201);
    const listed = (await (await app.request("/api/notes")).json()) as { title: string; author: string }[];
    expect(listed).toMatchObject([{ title: "Book the meeting room", author: "Local developer" }]);
  });

  it("refuse what is not a note, and what is not JSON", async () => {
    const { app } = local();
    const bad = await app.request("/api/notes", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ title: "" }),
    });
    expect(bad.status).toBe(422);
    const form = await app.request("/api/notes", { method: "POST", body: "title=x" });
    expect(form.status).toBe(415);
  });
});

describe("sign-in", () => {
  it("keeps the API closed without a session", async () => {
    const app = withOidc();
    expect((await app.request("/api/me")).status).toBe(401);
    expect((await app.request("/api/notes")).status).toBe(401);
  });

  it("sends the person to the issuer with PKCE, and back to the public address", async () => {
    const response = await withOidc().request("/auth/login");
    expect(response.status).toBe(302);
    const target = new URL(response.headers.get("location") ?? "");
    expect(target.origin + target.pathname).toBe("https://id.example.org/authorize");
    expect(target.searchParams.get("client_id")).toBe("notes");
    expect(target.searchParams.get("redirect_uri")).toBe("https://notes.example.org/auth/callback");
    expect(target.searchParams.get("code_challenge_method")).toBe("S256");
    expect(target.searchParams.get("state")).toBeTruthy();
    const cookie = response.headers.get("set-cookie") ?? "";
    expect(cookie).toMatch(/^signin=/);
    expect(cookie).toMatch(/HttpOnly/);
    expect(cookie).toMatch(/Secure/);
  });

  it("refuses a callback that this browser did not start", async () => {
    const response = await withOidc().request("/auth/callback?code=x&state=y");
    expect(response.status).toBe(400);
  });

  it("does not take a forged session cookie", async () => {
    const forged = Buffer.from(JSON.stringify({ sub: "x", name: "X", exp: 4102444800 })).toString("base64url");
    const response = await withOidc().request("/api/me", { headers: { Cookie: `session=${forged}.bad` } });
    expect(response.status).toBe(401);
  });
});
