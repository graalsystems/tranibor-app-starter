// SPDX-License-Identifier: Apache-2.0
/**
 * The application's settings, read from the environment once at start. Nothing here has a default that
 * is a secret, and no provider is named: sign-in is whatever OpenID Connect issuer the variables point at.
 */

export type AuthConfig =
  | {
      mode: "oidc";
      /** The issuer's URL; its discovery document is read at start. */
      issuer: string;
      clientId: string;
      /** Absent for a public client: the code is then exchanged with PKCE alone. */
      clientSecret: string | undefined;
      scopes: string;
    }
  | { mode: "none" };

export interface Config {
  port: number;
  /** Where the SQLite file lives (a volume in a cluster). */
  dataDir: string;
  /** The address people open, without a trailing slash: the sign-in's redirect is built from it. */
  appUrl: string;
  /** Signs the session cookie. Required with OIDC; at least 32 characters. */
  sessionSecret: string;
  auth: AuthConfig;
  /** The built web page to serve; absent in development, where Vite serves it. */
  staticDir: string | undefined;
}

export class ConfigError extends Error {}

const SECRET_MIN = 32;

function required(env: NodeJS.ProcessEnv, name: string): string {
  const value = env[name]?.trim();
  if (!value) throw new ConfigError(`${name} is not set`);
  return value;
}

function url(name: string, value: string): string {
  try {
    const parsed = new URL(value);
    if (parsed.protocol !== "https:" && parsed.protocol !== "http:") throw new Error();
  } catch {
    throw new ConfigError(`${name} is not an http(s) URL`);
  }
  return value.replace(/\/+$/, "");
}

export function loadConfig(env: NodeJS.ProcessEnv = process.env): Config {
  const port = Number(env.PORT ?? "8080");
  if (!Number.isInteger(port) || port < 1 || port > 65535) throw new ConfigError("PORT is not a port number");
  const mode = (env.AUTH_MODE ?? "oidc").trim();
  const base = {
    port,
    dataDir: env.DATA_DIR?.trim() || "./data",
    staticDir: env.STATIC_DIR?.trim() || undefined,
  };
  if (mode === "none") {
    // Sign-in switched off is for a developer's machine only: a deployment never runs without it.
    if (env.NODE_ENV === "production") throw new ConfigError("AUTH_MODE=none is refused in production");
    return {
      ...base,
      appUrl: url("APP_URL", env.APP_URL?.trim() || `http://localhost:${port}`),
      sessionSecret: "",
      auth: { mode: "none" },
    };
  }
  if (mode !== "oidc") throw new ConfigError("AUTH_MODE is `oidc` (the default) or `none`");
  const sessionSecret = required(env, "SESSION_SECRET");
  if (sessionSecret.length < SECRET_MIN) {
    throw new ConfigError(`SESSION_SECRET has fewer than ${SECRET_MIN} characters`);
  }
  return {
    ...base,
    appUrl: url("APP_URL", required(env, "APP_URL")),
    sessionSecret,
    auth: {
      mode: "oidc",
      issuer: url("OIDC_ISSUER", required(env, "OIDC_ISSUER")),
      clientId: required(env, "OIDC_CLIENT_ID"),
      clientSecret: env.OIDC_CLIENT_SECRET?.trim() || undefined,
      scopes: env.OIDC_SCOPES?.trim() || "openid profile email",
    },
  };
}
