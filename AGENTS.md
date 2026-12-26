Before work in this repository, read `../AGENTS.md` for shared organization and shell rules. If this repository is checked out alone, report that the shared file is unavailable. For work that needs the organization deploy plan, obtain that file before you proceed.

## Architecture

**QR Anvil** — a free QR code generator built with Next.js 16, React 19, Tailwind CSS 4, Clerk auth, and Prisma (PostgreSQL via `@prisma/adapter-pg`).

### Key flows

- **QR generation is client-side.** The `qr-code-styling` library renders QR codes in the browser (canvas/SVG). The server API (`/api/qr/generate`) only persists metadata and, for tracked QR codes, generates a short code. It does NOT generate images.
- **Content is UTF-8.** `qr-code-styling` writes only the low byte of each character, so each caller gives it `toQRByteString(content)` (`src/lib/qr-styling-options.ts`). ASCII content stays the same.
- **Direct vs Tracked QR codes.** Direct QR encodes content directly (no server round-trip needed for the data). Tracked QR encodes a redirect URL (`/r/[shortCode]`) that goes through the server, enabling scan analytics and editable destinations.
- **Redirect route** at `src/app/r/[shortCode]/route.ts` handles tracked QR scans: looks up destination, 302-redirects, then logs scan data with `after()` (geo from Cloudflare or Vercel headers via `src/lib/request.ts`, UA parsing, truncated IP). A deleted or unknown code gets a small page in Arabic or English, by the `Accept-Language` header.
- **Download formats:** PNG/SVG generated client-side via `qr-code-styling`, PDF via `pdf-lib` — all in the browser (`src/lib/qr-export.ts`). The PDF has the shapes of the SVG (`src/lib/svg-shapes.ts`, `src/lib/qr-pdf.ts`), which stay sharp at each print size. When that fails, the PDF holds the 600 px PNG.
- **Dashboard detail page** (`/dashboard/qr-codes/[id]`) re-renders the stored QR code for download and lets the owner edit the name and, for tracked codes, the destination URL (PATCH `/api/qr/[id]`). A destination is never a short link of this site (`isTrackableAddress` in `src/lib/qr.ts`), because such a code can open itself.

### Arabic pages

- `/ar` is the generator in Arabic (link, Wi-Fi, WhatsApp, text), with its own sign-in (`/ar/sign-in`, `/ar/sign-up`) and list of codes (`/ar/dashboard/qr-codes`). It uses the same API, database, and account as the English pages.
- **Two root layouts:** `src/app/(en)/layout.tsx` (`lang="en"`) and `src/app/ar/layout.tsx` (`lang="ar" dir="rtl"`). A link between the two languages is a plain `<a>` (full page load). `src/app/global-not-found.tsx` is the 404 page of an unknown address (`experimental.globalNotFound`), and `src/app/ar/[...rest]` the one below `/ar`.
- **Each root layout has its own stylesheet and fonts** (`globals.css`, `ar/ar.css`, `global-not-found.css`), and all of them use `theme.css`. Do not import `globals.css` in an Arabic file: it leaves out the classes of the Arabic pages, and Turbopack puts both languages in one stylesheet, so each page preloads the fonts of the other language. After a change, compare the `rel="preload"` font links in the served HTML of `/` and `/ar`.
- The generator is `src/components/ar/generator/`, its logic and texts are in `src/lib/ar/`. The English generator (`src/components/qr/qr-generator.tsx`) is separate. Both use `qr-preview.tsx`, `qr-styling-options.ts`, and `qr-export.ts`. The dashboard components in `src/components/dashboard/` take their text as a prop, and `src/lib/qr-code-queries.ts` has the queries of both languages.
- On `/ar`, a direct code needs no account for each type and format. A tracked code needs one.
- On a phone, the first button opens the share sheet with a PNG (`src/lib/share-picture.ts`, `src/lib/ar/code-files.ts`). The browser permits it only for some seconds after the tap, so make no request before it. A share and a download of the same code count one time.
- A text that comes when the user leaves a field goes through `src/components/ar/use-field-problem.ts`. It waits for the click that took the focus, because a page that moves at that moment makes the click miss its control.
- The work in the Arabic generator stays in the tab for the way through the sign-in (`src/lib/ar/draft.ts`). It never holds the Wi-Fi fields, and only the same user gets it back. A sign-out removes it, also in the other tabs with an Arabic page (`src/lib/ar/sign-out-signal.ts`), and an ended session only hides it (`src/lib/ar/account.ts` has the difference in the answers of Clerk).
- "باركود" is the usual word for a QR code in the Gulf. A tracked code is "باركود قابل للتعديل". Dates and numbers use Latin digits (`AR_LOCALE`). Put addresses and phone numbers in `<bdi>` or `dir="ltr"`.
- `src/lib/ar/clerk-text.ts` corrects and completes the Arabic text of `@clerk/localizations`. Keep that package at the version that `@clerk/ui` needs.
- `public/og/ar.png` is a screenshot of `scripts/og-ar.html`, because `next/og` does not join Arabic letters.

### Codes from a list

- `/bulk-qr-code-generator` and `/ar/bulk-qr-code-generator` are one tool (`src/components/bulk/`, logic in `src/lib/bulk/`). Its text comes as a prop (`text-en.ts`, `text-ar.ts`), so each page loads only its own language. Use logical classes (`ps-`, `text-start`), and do not put a shared component in `components/ar`: the English stylesheet does not read that folder.
- The page never guesses silently what a code opens, because a printed wrong code is expensive. `table.ts` splits the list strictly, `reading.ts` gives each meaning that the list does not exclude (headings, the number of cells, the type of the cells below each other), and `list.ts` asks one question when there is more than one. A text between links needs the user's tap. A list with two or more columns always tells, with the first code as an example, which column is the name on the label and which one is in the code, so a wrong guess is visible before the print. In a list of texts, one usual word is no proof ("Table | Oak wood", "Guest | Table"): the first row is a heading only with a second sign (`isHeading`), and the name is after the content only with a word for a name or an ID. With one sign, the page shows the choice and does not select it. Do not add a special case to a guess: add the list to `__tests__/bulk-readings.test.ts` with its codes or its question.
- A spreadsheet can have links behind words. `html-links.ts` reads them from the HTML text of a paste and shows them in the list. It uses the HTML only when all its letters agree with the plain text (a browser can add the descriptions of the pictures there, which are never names), and it takes the rows of the HTML when a cell of a web page has two lines. In each other case the page tells that the list did not get the links. A paste without such links stays the work of the browser.
- The squares of a code come from the matrix of `qr-code-styling` (`code-matrix.ts`, a private field with a test). The drawing is our own: PNG with whole pixels, SVG with one path, PDF with shapes. The logo needs version 3 or higher, because in a smaller code it covers the format squares.
- The sheet is a PDF and not a print page, because the sizes must be exact. `pdf-lib` does not join Arabic letters, so the names are pictures that a canvas draws. `sheet.ts` has the sizes of all sheets in mm, and the preview and the PDF use the same functions.
- The ZIP writer (`zip.ts`) does not compress, because PNG files are compressed already.
- Tracked codes of a list use the same reservation, activation, and limit as a single code (`editable-codes.ts`). `GET /api/qr/bulk` gives the codes of the account and the new codes that the limit permits now. A row with the same name and address as a saved code uses that code, so a second try makes no code twice. A row with the name of a saved code and another address waits for the user's choice, because a new code does not change the printed label. The page never changes the address of a saved code. Before a file is made, the page asks for the codes again, so a deleted code is not printed.
- The list leaves the page at a sign-out, also in another tab (`use-bulk-work.ts`). A change of the list or a setting stops a file that is not complete.
- `__tests__/bulk-files.test.ts` opens the made ZIP and PDF files and compares the name and the content of each code. `__tests__/bulk-tool.test.ts` runs the page with React, without a browser.

### Deployment

- Host: **Coolify** with the repository `Dockerfile` (Next.js `output: "standalone"`). The entrypoint runs `prisma migrate deploy` and then `node server.js`. Health check: `/api/health`.
- `NEXT_PUBLIC_*` variables must be marked "Available at build time" in Coolify. See `README.md` for the full table.
- Package manager is **npm** (`package-lock.json`). Do not add pnpm or yarn lock files.

### Tests

`npm test` runs Vitest on `__tests__/` (QR data builder, request helpers, short codes). `__tests__/qr-export-content.test.ts` renders SVG files and reads them back with a decoder. Add a test when you change `src/lib/qr.ts` or `src/lib/request.ts`.

### Brand

- Product name is **QR Anvil** (two words in copy; `qr-anvil` in file names and the domain `qr-anvil.com`, apex only, no www). The repository folder is `qr-anvil/`.
- The mark ("Cleft Corner") lives in `src/lib/brand.ts` as `MARK_PATH`. `src/components/brand/mark.tsx` renders it (`Mark`, `Logo`). `npm run icons` regenerates `public/logo/*`, both `favicon.ico` files, and `../kaflabs/qr-anvil-icon.png` from that path. Never hand-edit the PNGs.
- Header tagline is `BRAND_TAGLINE` in `src/lib/brand.ts`. The SEO tagline is separate (`SITE_TAGLINE` in `src/lib/seo.ts`).

### Auth & users

- Clerk handles authentication. `src/proxy.ts` runs `clerkMiddleware()` and protects no route by itself: each `/dashboard` page checks `auth()` and sends a signed-out visitor to the sign-in with a return path (`getSignInHref` in `src/lib/sign-in.ts`).
- Users are synced to the DB via Clerk webhooks (`/api/webhooks/clerk`) using Svix verification.
- `src/lib/auth.ts` provides `getCurrentUser()` to look up the DB user from the Clerk session.
- On the English pages, users must be logged in to use non-URL QR types (Wi-Fi, vCard, Email, SMS, WhatsApp, PDF, Plain Text) and to download in non-PNG formats (SVG, PDF). See "Arabic pages" for `/ar`.

### Data layer

- Prisma schema at `prisma/schema.prisma`. Generated client output goes to `src/generated/prisma/` (do NOT edit generated files).
- Models: `User`, `QRCode` (with `QRType` enum), `Scan`, and `QRGenEvent`.
- DB connection uses the `PrismaPg` adapter with `DATABASE_URL` env var.

### Project structure

- `src/components/qr/` — QR generator form (`qr-generator.tsx`), live preview (`qr-preview.tsx`), type-specific input fields (`qr-type-fields.tsx`)
- `src/lib/qr.ts` — Zod validation schema (`qrGenerateSchema`) and `buildQRData()` which converts structured input into QR-encodable strings (WIFI:, VCARD, mailto:, smsto:, etc.)
- `src/lib/constants.ts` — `QR_TYPE_INFO` and app constants
- Path alias: `@/*` maps to `./src/*`

### Styling

- Tailwind CSS 4 with `@tailwindcss/postcss`. Custom CSS variables for colors (`--color-primary`, etc.) defined in `src/app/theme.css`.
- Fonts: Outfit (sans) + Fraunces (serif), loaded via `next/font/google`. The Arabic pages add Rubik for the Arabic letters.
- Utility: `cn()` from `src/lib/utils.ts` (clsx + tailwind-merge).

<!-- BEGIN:nextjs-agent-rules -->
# This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` before writing any code. Heed deprecation notices.
<!-- END:nextjs-agent-rules -->
