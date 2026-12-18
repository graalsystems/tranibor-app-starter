// SPDX-License-Identifier: Apache-2.0
/** Start: read the settings, migrate the base, find the issuer, listen; stop cleanly on SIGTERM. */
import { serve } from "@hono/node-server";

import { createApp } from "./app.js";
import { discover } from "./auth.js";
import { loadConfig } from "./config.js";
import { migrate, openDatabase } from "./db.js";

function log(msg: string, fields: Record<string, unknown> = {}): void {
  console.log(JSON.stringify({ level: "info", msg, ...fields }));
}

const config = loadConfig();
const db = openDatabase(config.dataDir);
log("migrated", { applied: migrate(db) });
const issuer = config.auth.mode === "oidc" ? await discover(config.auth) : undefined;
if (config.auth.mode === "none") log("sign-in is off (AUTH_MODE=none): for a developer's machine only");

const server = serve({ fetch: createApp(config, db, issuer).fetch, port: config.port }, (info) =>
  log("listening", { port: info.port }),
);

function stop(): void {
  server.close(() => {
    db.close();
    process.exit(0);
  });
}
process.on("SIGTERM", stop);
process.on("SIGINT", stop);
