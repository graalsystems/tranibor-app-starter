// SPDX-License-Identifier: Apache-2.0
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { App } from "../../src/client/App";

function answer(routes: Record<string, { status: number; body: unknown }>) {
  vi.stubGlobal(
    "fetch",
    vi.fn(async (input: string) => {
      const found = routes[input] ?? { status: 404, body: { error: "not found" } };
      return new Response(JSON.stringify(found.body), { status: found.status });
    }),
  );
}

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("App", () => {
  it("asks a signed-out person to sign in", async () => {
    answer({ "/api/me": { status: 401, body: {} }, "/api/notes": { status: 401, body: {} } });
    render(<App />);
    expect(await screen.findByRole("link", { name: "Sign in" })).toHaveProperty("href", "http://localhost:3000/auth/login");
  });

  it("lists the notes of a signed-in person", async () => {
    answer({
      "/api/me": { status: 200, body: { sub: "1", name: "Ada" } },
      "/api/notes": {
        status: 200,
        body: [{ id: 1, title: "Water the plants", body: "", author: "Ada", createdAt: "2026-01-05T09:00:00Z" }],
      },
    });
    render(<App />);
    expect(await screen.findByText("Water the plants")).toBeTruthy();
    expect(screen.getByText("Signed in as Ada.")).toBeTruthy();
  });
});
