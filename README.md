# tranibor-app-starter

A starter for an application that [Tranibor](https://github.com/graalsystems/tranibor) delivers: when Ask
proposes an application rather than an artifact, the platform starts a new repository from this template, and
a workflow's agents deliver the application in it. It is also an ordinary GitHub template: **Use this template**
starts a repository from it by hand.

It is small on purpose, and every part of it is real:

- **The look of Tranibor's artifacts**: the graal design system's published packages (`@graalsystems/react`,
  `@graalsystems/tailwind`, `@graalsystems/tokens`, `@graalsystems/theme`, `@graalsystems/fonts`, Apache-2.0,
  on npm), with the `graal` theme.
- **The commands an agent runs**, named in [AGENTS.md](AGENTS.md): build, test, lint, type-check.
- **A CI** that runs them on every pull request ([.github/workflows/ci.yml](.github/workflows/ci.yml)), with
  its actions pinned by commit.
- **Its deployment**: a [Helm chart](chart/) with readiness (`/readyz`, the base answers) and liveness
  (`/healthz`) probes, and a [Dockerfile](Dockerfile).
- **Sign-in through OpenID Connect**, configured by environment variables: no provider is named in the code.
- **Data**: SQLite, through Node's built-in `node:sqlite`, with migrations run at start. The example has one
  table, `notes`.
- **No secret**: the chart names a Secret that the platform running the application creates.

## Run it

Node 24:

```bash
npm ci
AUTH_MODE=none npm run dev:server   # the API on :8080, sign-in off (a developer's machine only)
npm run dev:web                     # the page on http://localhost:5173
```

## Settings

| Variable | Meaning |
| --- | --- |
| `APP_URL` | The address people open; the sign-in returns to `<APP_URL>/auth/callback`. |
| `OIDC_ISSUER` | Your identity provider's issuer URL; its discovery document is read at start. |
| `OIDC_CLIENT_ID` | The application's client at that provider. |
| `OIDC_CLIENT_SECRET` | Its secret, for a confidential client; absent for a public client (PKCE alone). |
| `OIDC_SCOPES` | Default `openid profile email`. |
| `SESSION_SECRET` | Signs the session cookie; at least 32 characters. |
| `DATA_DIR` | Where `app.db` lives; `/data` in the image, a volume in the chart. |
| `PORT` | Default `8080`. |
| `AUTH_MODE` | `oidc` (default) or `none`, which is refused when `NODE_ENV=production`. |

Register the client at your provider with the redirect URI `<APP_URL>/auth/callback`. The session is a signed,
HTTP-only cookie that holds who the person is for eight hours; no token is kept.

## Data

SQLite keeps the starter to one process and one file, and it is enough for many small applications. It also
means **one replica** (the chart says so: `replicas: 1`, `Recreate`). When the application needs more than one
replica, or a base the platform backs up for you, move to PostgreSQL: keep the migrations' shape (an ordered,
append-only list run at start) and change `db.ts`.

## Deploy it

```bash
docker build -t ghcr.io/example/app:0.1.0 .
kubectl create secret generic app-secrets \
  --from-literal=SESSION_SECRET="$(openssl rand -base64 48)" \
  --from-literal=OIDC_CLIENT_SECRET=...
helm upgrade --install app chart \
  --set image.repository=ghcr.io/example/app \
  --set existingSecret=app-secrets \
  --set appUrl=https://app.example.org \
  --set oidc.issuer=https://id.example.org/realms/example \
  --set oidc.clientId=app
```

## License

Apache License 2.0, see [LICENSE](LICENSE).
