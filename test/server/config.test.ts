// SPDX-License-Identifier: Apache-2.0
import { describe, expect, it } from "vitest";

import { ConfigError, loadConfig } from "../../src/server/config.js";

const OIDC = {
  APP_URL: "https://notes.example.org/",
  SESSION_SECRET: "x".repeat(32),
  OIDC_ISSUER: "https://id.example.org/realms/example",
  OIDC_CLIENT_ID: "notes",
};

describe("loadConfig", () => {
  it("reads OIDC from the environment, the provider named by its issuer only", () => {
    const config = loadConfig(OIDC);
    expect(config.appUrl).toBe("https://notes.example.org");
    expect(config.auth).toEqual({
      mode: "oidc",
      issuer: "https://id.example.org/realms/example",
      clientId: "notes",
      clientSecret: undefined,
      scopes: "openid profile email",
    });
    expect(config.port).toBe(8080);
  });

  it.each(["APP_URL", "SESSION_SECRET", "OIDC_ISSUER", "OIDC_CLIENT_ID"])("refuses to start without %s", (name) => {
    expect(() => loadConfig({ ...OIDC, [name]: "" })).toThrow(new ConfigError(`${name} is not set`));
  });

  it("refuses a short session secret", () => {
    expect(() => loadConfig({ ...OIDC, SESSION_SECRET: "short" })).toThrow(ConfigError);
  });

  it("switches sign-in off on a developer's machine only", () => {
    expect(loadConfig({ AUTH_MODE: "none" }).auth).toEqual({ mode: "none" });
    expect(() => loadConfig({ AUTH_MODE: "none", NODE_ENV: "production" })).toThrow(ConfigError);
  });
});
