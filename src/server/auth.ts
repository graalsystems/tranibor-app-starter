// SPDX-License-Identifier: Apache-2.0
/**
 * Sign-in through any OpenID Connect issuer (authorization code with PKCE), and the session it leaves:
 * a signed, HTTP-only cookie holding who the person is, for eight hours. No token is kept.
 */
import type { Context, Hono, MiddlewareHandler } from "hono";
import { deleteCookie, getSignedCookie, setSignedCookie } from "hono/cookie";
import * as oidc from "openid-client";

import type { AuthConfig, Config } from "./config.js";

export interface User {
  sub: string;
  name: string;
  email?: string;
}

export interface Env {
  Variables: { user: User | undefined };
}

const SESSION = "session";
const TRANSACTION = "signin";
const SESSION_S = 8 * 60 * 60;
const TRANSACTION_S = 10 * 60;
/** Who a developer is when sign-in is switched off (`AUTH_MODE=none`, never in production). */
export const LOCAL_USER: User = { sub: "local", name: "Local developer" };

/** The issuer's configuration, from its discovery document. */
export async function discover(auth: Extract<AuthConfig, { mode: "oidc" }>): Promise<oidc.Configuration> {
  const issuer = new URL(auth.issuer);
  const local = issuer.protocol === "http:" && ["localhost", "127.0.0.1"].includes(issuer.hostname);
  return oidc.discovery(
    issuer,
    auth.clientId,
    auth.clientSecret,
    auth.clientSecret ? undefined : oidc.None(),
    // An issuer on the developer's own machine may answer over http; any other must use https.
    local ? { execute: [oidc.allowInsecureRequests] } : undefined,
  );
}

function cookieOptions(config: Config, maxAge: number, path = "/") {
  return {
    httpOnly: true,
    secure: config.appUrl.startsWith("https://"),
    sameSite: "Lax" as const,
    path,
    maxAge,
  };
}

/** Puts the signed-in person, if any, in `c.var.user`. */
export function session(config: Config): MiddlewareHandler<Env> {
  return async (c, next) => {
    if (config.auth.mode === "none") {
      c.set("user", LOCAL_USER);
      return next();
    }
    const raw = await getSignedCookie(c, config.sessionSecret, SESSION);
    c.set("user", raw ? readSession(raw) : undefined);
    return next();
  };
}

function readSession(raw: string): User | undefined {
  try {
    const value = JSON.parse(Buffer.from(raw, "base64url").toString("utf8")) as User & { exp: number };
    if (typeof value.sub !== "string" || typeof value.exp !== "number" || value.exp < Date.now() / 1000) {
      return undefined;
    }
    return { sub: value.sub, name: value.name, ...(value.email ? { email: value.email } : {}) };
  } catch {
    return undefined;
  }
}

function writeSession(user: User): string {
  const exp = Math.floor(Date.now() / 1000) + SESSION_S;
  return Buffer.from(JSON.stringify({ ...user, exp }), "utf8").toString("base64url");
}

/** `/auth/login`, `/auth/callback` and `/auth/logout`. */
export function authRoutes(app: Hono<Env>, config: Config, issuer: oidc.Configuration | undefined): void {
  if (config.auth.mode !== "oidc" || issuer === undefined) {
    app.get("/auth/login", (c) => c.redirect("/"));
    app.post("/auth/logout", (c) => c.body(null, 204));
    return;
  }
  const { scopes } = config.auth;
  const redirectUri = `${config.appUrl}/auth/callback`;

  app.get("/auth/login", async (c) => {
    const verifier = oidc.randomPKCECodeVerifier();
    const state = oidc.randomState();
    const nonce = oidc.randomNonce();
    const target = oidc.buildAuthorizationUrl(issuer, {
      redirect_uri: redirectUri,
      scope: scopes,
      code_challenge: await oidc.calculatePKCECodeChallenge(verifier),
      code_challenge_method: "S256",
      state,
      nonce,
    });
    const transaction = Buffer.from(JSON.stringify({ verifier, state, nonce }), "utf8").toString("base64url");
    await setSignedCookie(
      c,
      TRANSACTION,
      transaction,
      config.sessionSecret,
      cookieOptions(config, TRANSACTION_S, "/auth"),
    );
    return c.redirect(target.href);
  });

  app.get("/auth/callback", async (c: Context<Env>) => {
    const raw = await getSignedCookie(c, config.sessionSecret, TRANSACTION);
    deleteCookie(c, TRANSACTION, { path: "/auth" });
    if (!raw) return c.text("The sign-in expired or was not started here: open the page again.", 400);
    const { verifier, state, nonce } = JSON.parse(Buffer.from(raw, "base64url").toString("utf8")) as {
      verifier: string;
      state: string;
      nonce: string;
    };
    // Behind a proxy the request's own host is the pod's: the callback is the public address.
    const current = new URL(c.req.url);
    const callback = new URL(`${redirectUri}${current.search}`);
    try {
      const tokens = await oidc.authorizationCodeGrant(issuer, callback, {
        pkceCodeVerifier: verifier,
        expectedState: state,
        expectedNonce: nonce,
        idTokenExpected: true,
      });
      const claims = tokens.claims();
      if (claims === undefined) return c.text("The issuer returned no identity.", 502);
      const user: User = {
        sub: claims.sub,
        name: String(claims.name ?? claims.preferred_username ?? claims.email ?? claims.sub),
        ...(typeof claims.email === "string" ? { email: claims.email } : {}),
      };
      await setSignedCookie(c, SESSION, writeSession(user), config.sessionSecret, cookieOptions(config, SESSION_S));
      return c.redirect("/");
    } catch (error) {
      // The reason, never a token: openid-client's errors carry no credential.
      console.warn(JSON.stringify({ level: "warn", msg: "sign-in refused", error: String(error) }));
      return c.text("The sign-in was refused. Open the page again to retry.", 400);
    }
  });

  app.post("/auth/logout", (c) => {
    deleteCookie(c, SESSION, { path: "/" });
    return c.body(null, 204);
  });
}
