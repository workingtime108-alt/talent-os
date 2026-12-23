# TalentOS

An all-in-one talent acquisition workspace: AI Copilot, JD builder, resume screener, sourcing copilot, outreach studio, scorecards, interview prep, and lateral and campus funnels. All tools share one Postgres database, and all of them work without an AI key.

## Run it on a laptop or VPS

You need Docker.

```bash
cp .env.example .env      # set APP_PASSWORD, POSTGRES_PASSWORD and APP_SECRET
docker compose up -d --build
```

Open http://localhost:3000 and sign in as `recruiter` with your `APP_PASSWORD`. Data stays in the `talentos-data` volume.

To update, run `git pull && docker compose up -d --build`. Database changes apply on start.

**On a VPS,** serve it over HTTPS, because the password is sent with every request. Point your domain at the server, keep `BIND_ADDRESS=127.0.0.1`, and put [Caddy](https://caddyserver.com/docs/install) in front. It gets a certificate for you:

```
talent.example.com {
    reverse_proxy 127.0.0.1:3000
}
```

## Run it on a cloud host

Push this code to your own Git repository first. Each host builds the `Dockerfile`, runs the migrations on start and serves HTTPS. Set `APP_PASSWORD` and `APP_SECRET` on all of them, and use `/api/health` as the health check.

**Railway**
1. Create a project from your repository, then add a PostgreSQL database to it.
2. In the app's variables, add `DATABASE_URL` = `${{Postgres.DATABASE_URL}}`, `APP_PASSWORD` and `APP_SECRET`.
3. Under Settings > Networking, generate a domain.

**Render**
1. Create a Postgres database, then a Web Service from your repository in the same region, with the Docker runtime.
2. Add `DATABASE_URL` (the database's internal URL), `APP_PASSWORD` and `APP_SECRET`.
3. Set the health check path to `/api/health`.

**Fly.io**
```bash
fly launch --no-deploy --internal-port 3000
fly mpg create
fly mpg attach <CLUSTER_ID> -a <APP_NAME>
fly secrets set APP_PASSWORD=... APP_SECRET=... DATABASE_URL_UNPOOLED=<direct connection URL>
fly deploy
```
`mpg attach` sets a pooled `DATABASE_URL`. Migrations need the direct one from the cluster's Connect page.

## Settings

| Variable | Purpose |
| --- | --- |
| `APP_PASSWORD` | Required when you host it yourself. 12 or more characters. The app stays locked without it. |
| `APP_USER` | Sign-in name. `recruiter` by default. |
| `DATABASE_URL` | Postgres connection. Required in production. |
| `DATABASE_URL_UNPOOLED` | Direct connection for migrations, if `DATABASE_URL` uses a pooler. |
| `APP_SECRET` | Encrypts the saved AI key. Without it, the encryption key is kept in the same database, which protects less. |
| `OPENAI_API_KEY` | Optional AI key. A key saved in Settings is used first. OpenAI, xAI, Groq, Gemini and OpenRouter keys are recognised. |
| `OPENAI_BASE_URL`, `OPENAI_MODEL` | Optional. Another OpenAI-compatible endpoint, or another model. |
| `AI_DAILY_LIMIT` | Live AI calls allowed per day. 500 by default. |
| `ALLOW_PRIVATE_AI_URLS` | `true` lets Settings use a model on your own network, such as Ollama. |

## Move your data

Settings > Backup and restore downloads the whole workspace as one JSON file, resumes included. Restore that file in any other copy of TalentOS. The AI key is never in the file.

## Develop

```bash
npm install
npm run dev          # http://localhost:3000, data in .pglite/, no password
npm run typecheck && npm test
```

The app also publishes to Grok Build unchanged. There, Grok Bot sign-in replaces `APP_PASSWORD`, and `cursor-app.json` provides the database. The `cursor/` folder is used only there and for local development.
