# AGENTS.md

This repository is an application started from `tranibor-app-starter`. Read this file before you change it.

## Commands

Node 24 (`.nvmrc`). Install once with `npm ci`, then:

| What | Command |
| --- | --- |
| Build (the web page into `dist/client`, the server into `dist/server`) | `npm run build` |
| Test (server and web page, Vitest) | `npm test` |
| Lint (ESLint) | `npm run lint` |
| Type-check (TypeScript, the page, the server and the tests) | `npm run typecheck` |
| Run the built application | `npm start` |
| Develop: the server on :8080, then the page on :5173 | `npm run dev:server` and `npm run dev:web` |
| Check the chart | `helm lint chart --set existingSecret=app-secrets` |

The CI (`.github/workflows/ci.yml`) runs lint, typecheck, test and build, the chart's lint and the image's build
on every pull request. A change is done when all four commands pass on your machine.

For a run on your machine without an identity provider: `AUTH_MODE=none npm run dev:server` (refused when
`NODE_ENV=production`).

## Layout

- `src/server/`: the HTTP server (Hono on Node). `config.ts` reads every setting from the environment,
  `db.ts` opens SQLite (`node:sqlite`) and runs the migrations, `migrations.ts` holds them, `auth.ts` is the
  OpenID Connect sign-in, `app.ts` the routes.
- `src/client/`: the web page (React 19, Vite, Tailwind 4) in the graal design system.
- `test/server/`, `test/client/`: the tests, one file per module.
- `chart/`: the Helm chart that deploys it, with its probes (`/readyz`, `/healthz`).

## Rules

- **The look is the design system's.** Use the components of `@graalsystems/react` (`Button`, `Field`,
  `Input`, `Table`, `CardWithHeader`, `PageHeader`, `Empty`, `ErrorNote`...) and the colour roles of the
  preset (`bg-surface-1`, `text-muted-foreground`, `border-border`). Write no colour value, and add no other
  component library.
- **No secret in the repository.** Every setting is an environment variable (`src/server/config.ts`,
  `.env.example`); a secret's value is set by the platform that runs the application, in the Secret the chart
  names (`existingSecret`). Never log a token, a cookie or a secret.
- **Migrations are append-only.** Add a new entry at the end of `MIGRATIONS`; never edit one that shipped.
  They run at start, each in a transaction, before the server listens.
- **Sign-in names no provider.** It is whatever OpenID Connect issuer `OIDC_ISSUER` points at.
- **Every route but the probes and the page requires a session.** A new `/api/*` route checks `c.get("user")`.
- **A behaviour comes with its test**, in the file of its module.
