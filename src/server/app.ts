// SPDX-License-Identifier: Apache-2.0
/** The HTTP application: probes, the notes API, sign-in, and the built web page. */
import { readFileSync } from "node:fs";
import { join } from "node:path";

import { serveStatic } from "@hono/node-server/serve-static";
import { Hono } from "hono";
import { secureHeaders } from "hono/secure-headers";
import type * as oidc from "openid-client";

import { authRoutes, session, type Env } from "./auth.js";
import type { Config } from "./config.js";
import { ready, type Database } from "./db.js";
import { addNote, checkedNote, listNotes } from "./notes.js";

export function createApp(config: Config, db: Database, issuer?: oidc.Configuration): Hono<Env> {
  const app = new Hono<Env>();
  app.use(secureHeaders());

  // Liveness: the process answers. Readiness: and its base does too.
  app.get("/healthz", (c) => c.json({ status: "ok" }));
  app.get("/readyz", (c) => (ready(db) ? c.json({ status: "ready" }) : c.json({ status: "not ready" }, 503)));

  app.use("/api/*", session(config));
  app.use("/auth/*", session(config));
  authRoutes(app, config, issuer);

  app.get("/api/me", (c) => {
    const user = c.get("user");
    return user ? c.json(user) : c.json({ error: "sign in first" }, 401);
  });
  app.get("/api/notes", (c) => {
    if (!c.get("user")) return c.json({ error: "sign in first" }, 401);
    return c.json(listNotes(db));
  });
  app.post("/api/notes", async (c) => {
    const user = c.get("user");
    if (!user) return c.json({ error: "sign in first" }, 401);
    // JSON only: a form posted from another site cannot send it without a preflight.
    if (!c.req.header("content-type")?.startsWith("application/json")) {
      return c.json({ error: "send application/json" }, 415);
    }
    const note = checkedNote(await c.req.json().catch(() => undefined));
    if (typeof note === "string") return c.json({ error: note }, 422);
    return c.json(addNote(db, note, user.name), 201);
  });
  app.all("/api/*", (c) => c.json({ error: "not found" }, 404));

  if (config.staticDir) {
    const root = config.staticDir;
    app.use("/*", serveStatic({ root }));
    const index = readFileSync(join(root, "index.html"), "utf8");
    app.get("*", (c) => c.html(index));
  }
  return app;
}
