# QR Anvil

QR codes with your logo, editable Tracked codes, and scan analytics. The images are made in your browser. A [KafLabs](https://kaflabs.com) product.

**[Open QR Anvil](https://qr-anvil.com)** · [QR code scanner](https://qr-anvil.com/qr-code-scanner) · [Report an issue](https://github.com/Ahmad-Alkaf/qr-anvil/issues)

![The QR Anvil generator with a center logo, the dot pattern, and the live preview](docs/screenshots/generator.png)

If QR Anvil is useful to you, please star the repository. It helps other people find it.

## Features

- **8 QR types:** URL, Wi-Fi, vCard, Email, SMS, WhatsApp, PDF link, and plain text.
- **No account for a URL code:** make a URL QR code and download the PNG without sign-up.
- **Your logo in the center:** QR Anvil resizes the image, keeps the pattern around it clear, and sets the maximum scan recovery.
- **Styles:** dot patterns, corner shapes, colors, and a transparent background.
- **Direct codes:** the content is in the image. The browser makes it, and the server does not store it unless you sign in.
- **Tracked codes** (free account): the code opens a short redirect link, so you can change the destination after you print it and see scan counts by country, city, device, operating system, browser, and time. Stored scan IPs are truncated.
- **Downloads:** PNG, SVG, and PDF, all made in the browser. SVG and PDF need a free account. No watermark.
- **Many codes from one list:** [paste a list or open a CSV file](https://qr-anvil.com/bulk-qr-code-generator) and get one named code for each row, up to 500, on a label sheet to print (PDF) and as PNG or SVG files in a ZIP. No account for direct codes. Signed in, the links can become tracked codes in the same step. Also [in Arabic](https://qr-anvil.com/ar/bulk-qr-code-generator).
- **Arabic:** the generator is also at [/ar](https://qr-anvil.com/ar), right to left, for links, Wi-Fi, WhatsApp, and text. There, direct codes need no account in any format.
- **Scanner:** read a QR code with the camera or from an image at [/qr-code-scanner](https://qr-anvil.com/qr-code-scanner).

## Stack

- Next.js 16, React 19, Tailwind CSS 4
- Clerk (auth), Prisma 7 + PostgreSQL (data)
- QR images are generated in the browser with `qr-code-styling`. The server only stores metadata and serves the `/r/[shortCode]` redirect for Tracked QR codes.

## Design decisions

- QR images and downloads are rendered in the browser. The server stores metadata, not generated images.
- Direct codes contain the content itself. Tracked codes use a short redirect so the destination can change after printing and scans can be counted.
- Clerk manages accounts. Prisma and PostgreSQL store saved codes and scan history.
- Shared validation keeps the QR content formats consistent across the generator and API.

## Quick start

You need Node.js 20.19+, 22.12+, or 24+ (Prisma 7 needs one of them; the Docker image uses Node.js 24), a PostgreSQL database, and a [Clerk](https://clerk.com) application (a development instance is enough).

```bash
npm install
cp .env.example .env        # fill in DATABASE_URL and the Clerk keys
npx prisma migrate dev      # creates the schema in your local PostgreSQL
npm run dev
```

Open <http://localhost:3000>.

### Run it with Docker

The `Dockerfile` builds a standalone production image. `NEXT_PUBLIC_*` values go in at build time; the container applies the database migrations when it starts.

```bash
docker build -t qr-anvil \
  --build-arg NEXT_PUBLIC_SITE_URL=http://localhost:3000 \
  --build-arg NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY=<your Clerk publishable key> .
docker run -p 3000:3000 \
  -e DATABASE_URL=<your PostgreSQL connection string> \
  -e CLERK_SECRET_KEY=<your Clerk secret key> \
  qr-anvil
```

Inside the container, `localhost` is the container itself. For a database on your machine: with Docker Engine on Linux, replace `-p 3000:3000` with `--network host` (Docker ignores `-p` on the host network, and the app is then on port 3000 of your machine) and keep `localhost` in `DATABASE_URL`; with Docker Desktop (macOS, Windows, or Linux), use the host `host.docker.internal` in `DATABASE_URL`.

For a production setup (domain, webhook, health check), see [Deploy on Coolify](#deploy-on-coolify).

Useful scripts:

| Script | Purpose |
|---|---|
| `npm run build` | `prisma generate` + `next build` |
| `npm run lint` | ESLint |
| `npm run typecheck` | `tsc --noEmit` |
| `npm run db:migrate` | Create and apply a migration in development |
| `npm run db:deploy` | Apply pending migrations (production) |
| `npm run db:studio` | Prisma Studio |

## Environment variables

See `.env.example`. `NEXT_PUBLIC_*` values are inlined into the client bundle at **build** time. All other values are read at **run** time.

| Variable | When | Note |
|---|---|---|
| `NEXT_PUBLIC_SITE_URL` | build | Canonical origin, for example `https://qr-anvil.com`. Tracked QR codes embed it forever. |
| `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY` | build | Clerk production instance |
| `NEXT_PUBLIC_CLERK_SIGN_IN_URL` etc. | build | `/sign-in`, `/sign-up`, `/dashboard`, `/dashboard` |
| `NEXT_PUBLIC_GOOGLE_SITE_VERIFICATION` | build | Optional. Google Search Console HTML-tag verification token. Leave empty to skip the meta tag. |
| `DATABASE_URL` | run | PostgreSQL connection string |
| `CLERK_SECRET_KEY` | run | Clerk production instance |
| `CLERK_WEBHOOK_SECRET` | run | Clerk webhook endpoint `/api/webhooks/clerk` (events `user.created`, `user.updated`, `user.deleted`) |
| `UPSTASH_REDIS_REST_URL`, `UPSTASH_REDIS_REST_TOKEN` | run | Optional. Without them the public API routes have no rate limit. |

## Deploy on Coolify

The repository ships a multi-stage `Dockerfile` that builds a Next.js standalone image. On start the container runs `prisma migrate deploy` and then the server.

1. **Database.** Create a PostgreSQL resource in Coolify (or use a managed provider). Copy its connection string.
2. **Application.** New resource, source = this repository, build pack = **Dockerfile**, port **3000**.
3. **Environment variables.** Add every row from the table above. For each `NEXT_PUBLIC_*` variable tick **"Available at build time"** (Coolify passes them as `--build-arg`). Runtime variables need no build flag.
4. **Domain.** The canonical host is the apex `https://qr-anvil.com` (no www). Set it as the Coolify domain and in `NEXT_PUBLIC_SITE_URL`. Let Coolify issue the certificate. Redirect `www.qr-anvil.com` to the apex with a 301.
5. **Health check.** Path `/api/health`, port 3000. It returns 200 only when the database answers.
6. **Clerk.** In the Clerk dashboard create the production instance, add the domain, and register the webhook `https://<domain>/api/webhooks/clerk`. Paste its signing secret into `CLERK_WEBHOOK_SECRET`.
7. **Deploy.** Watch the logs: the first lines show the migrations being applied.

### Scan location (country and city)

The redirect route reads location from proxy headers:

- Cloudflare in front of Coolify: `cf-ipcountry` is always sent. For city data enable the managed transform **"Add visitor location headers"**, which sends `cf-ipcity`.
- Vercel: `x-vercel-ip-country`, `x-vercel-ip-city`.
- No proxy that adds location headers: country and city stay empty. Device, OS, browser, and time are still recorded.

Client IPs are read from `cf-connecting-ip`, then `x-forwarded-for`, then `x-real-ip`. Stored scan IPs are truncated (last IPv4 octet removed).

### After deploy

- Sign up, create a Tracked QR code, scan it, and check the analytics row in the dashboard.
- Open `/sitemap.xml`, `/robots.txt`, `/manifest.webmanifest`, `/opengraph-image`, `/api/health`.
- Footer links to the kaflabs.com privacy and terms pages open.

## Project structure

- `src/app/` routes (App Router). `src/app/r/[shortCode]/route.ts` is the redirect.
- `src/app/(en)/` English pages, `src/app/ar/` Arabic pages. Each has its own root layout.
- `src/components/qr/` generator UI, live preview, per-type input fields.
- `src/components/ar/` and `src/lib/ar/` Arabic generator, texts, and formats.
- `src/components/bulk/` and `src/lib/bulk/` codes from a list, in both languages.
- `src/lib/qr.ts` validation schema and `buildQRData()` (WIFI:, vCard, mailto:, smsto:, wa.me).
- `src/lib/qr-export.ts` browser-side PNG/SVG/PDF rendering.
- `src/lib/request.ts` client IP and geo header helpers.
- `prisma/schema.prisma` and `prisma/migrations/`. The generated client goes to `src/generated/prisma/` (ignored by git).

## Checks and license

Run `npm run typecheck`, `npm run lint`, and `npm test` before submitting a change.
Vitest checks QR content building, request helpers, and short codes. Account and scan flows also need checks with local service settings.

Copyright (C) KafLabs (https://kaflabs.com). QR Anvil is open source under the [GNU Affero General Public License v3.0](LICENSE) (`AGPL-3.0-only`). If you change it and run it as a network service, you must offer the changed source to its users. See the license for the conditions.
