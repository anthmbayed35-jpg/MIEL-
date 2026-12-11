# MIEL+ operations guide

Everything needed to run the store in production on Railway. Variable **names** only: never paste values into chat, tickets or git.

## 1. How it is built

| Part | What | Where |
|---|---|---|
| App | Next.js standalone server (`npm run build`, `npm start`), **one instance** | Railway service |
| Database | One SQLite file (WAL mode), SQL migrations applied automatically at start | volume, `/data/miel.db` |
| Product photos you upload | AVIF + WebP files | volume, `/data/uploads` |
| Backups | nightly snapshots (+ optional encrypted off-site copy) | volume, `/data/backups` |
| Sign-in | email + password (argon2id), database sessions, optional TOTP 2FA | in the database |
| Live alerts | Server-Sent Events, with 30 s polling as the fallback | in the app process |
| Email | Brevo API (default) or any SMTP server | external |

**The volume is the store.** Everything customers and you created lives in `/data`. Redeploys replace the app but keep `/data`. If the volume is lost and there is no backup, the data is lost. See section 6.

### Why exactly one replica
The database is a single file on one volume, a volume can only be attached to one instance, and the live-alert bus and the order lock live inside that one process. Running two instances would split the alerts (each admin would only see events from "their" instance) and cannot share the file. `railway.json` sets `numReplicas: 1`; never raise it. A redeploy has a few seconds of overlap while the new instance passes its health check, which is fine because SQLite takes a write lock per order.

## 2. Environment variables

Set these as **Railway service variables** (project → environment → the web service → **Variables**) and, for your computer, in a git-ignored `.env.local`.

> **Every variable below must exist at BUILD time**, not only at runtime. The build validates them and bakes `NEXT_PUBLIC_SITE_URL` into the browser code. Railway passes service variables to the build automatically; set them **before** the first deploy, and **redeploy after changing `NEXT_PUBLIC_SITE_URL`** (a restart is not enough).
> The volume is **not** mounted during the build, only at runtime. That is fine: the build never opens the database.

| Variable | Needed in | Secret? | Purpose |
|---|---|---|---|
| `MIEL_ENV` | production, staging | no | `production`, `staging` or `development`. Must be `production` exactly in the Railway environment named `production` |
| `NEXT_PUBLIC_SITE_URL` | all hosted | no | the final domain, `https://…`, no trailing slash. The ONLY source of absolute URLs: sitemap, robots, Open Graph, invite and reset links. Build-time |
| `DATABASE_PATH` | all hosted | no | absolute path of the database file. Production: `/data/miel.db` (the volume mount path + file name) |
| `AUTH_SECRET` | all hosted | **YES** | 32+ random characters. Encrypts two-factor secrets and salts hashes in logs and rate limits. Changing it invalidates every enrolled authenticator (people re-enrol) |
| `SITE_MODE` | optional | no | `live` (default) or `maintenance`. In maintenance the public storefront is the 503 "MIEL+ is under development" page and no order can be placed; admin, sign-in, `/api/health` and uploads stay open. Read at runtime: change the variable and restart, no rebuild. Anything else is refused at build and start |
| `COPY_CLAIMS` | optional | no | Storefront wording. Default ON (full product copy). `off` switches every product line to the facts-only fallback (see `docs/COPY.md`). Read per request: change it and restart, no rebuild |
| `MAIL_FROM` | optional until mail is set up | no | sender, e.g. `MIEL+ <orders@your-domain.com>` (a verified sender, see section 7) |
| `BREVO_API_KEY` | optional until mail is set up | **YES** | Brevo API key |
| `MAIL_PROVIDER` | optional | no | `brevo` (default) or `smtp` |
| `SMTP_URL` | when `MAIL_PROVIDER=smtp` (optional) | **YES** | `smtp://user:password@host:587` |
| `STORE_TIMEZONE` | optional | no | defaults to `Asia/Beirut` |
| `GOOGLE_MAPS_API_KEY` | optional | no | turns on the optional "Pin your location" step at checkout (Google Maps JavaScript API + Places). Without it the step does not exist. Restrict the key by website (HTTP referrer) in Google Cloud: see section 18 |
| `BACKUP_S3_BUCKET`, `BACKUP_S3_ENDPOINT`, `BACKUP_S3_REGION`, `BACKUP_S3_ACCESS_KEY_ID`, `BACKUP_S3_SECRET_ACCESS_KEY`, `BACKUP_S3_PREFIX` | optional | key and secret: **YES** | off-site backup bucket (section 6). Keep the encryption key too |
| `BACKUP_ENCRYPTION_KEY` | required when `BACKUP_S3_BUCKET` is set | **YES** | 32+ characters. Encrypts each off-site backup. **Store it somewhere other than Railway**: without it the off-site copies cannot be opened |
| `BACKUPS_DISABLED` | never in production | no | `1` turns off the nightly backups (tests only) |
| `MIGRATIONS_DIR` | optional | no | override the migrations folder (default `./migrations`) |
| `SKIP_ENV_CHECK` | never | no | bypasses the startup check (emergency/CI) |

Railway sets `PORT` and `RAILWAY_ENVIRONMENT_NAME` itself; do not set them. `npm run check-env` checks your environment without printing values. The build and the server **refuse to start** with a clear message when a hosted environment is missing `MIEL_ENV`, `NEXT_PUBLIC_SITE_URL`, `DATABASE_PATH` or `AUTH_SECRET`, when `MIEL_ENV` disagrees with the Railway environment name, or when `SITE_MODE` has a value other than `live`/`maintenance`. **Email is optional until configured** (section 7): the app never fails because of missing mail variables.

## 3. Exact Railway steps (first deploy)

1. Run `npm run verify` locally (everything green).
2. **Railway → New Project → Deploy from GitHub repo**, pick this repository and branch. Name the environment `production`.
3. **Service → Settings → Region**: Europe West (Amsterdam). Replicas: **1** (set in the dashboard; `railway.json` also says 1).
4. **Service → Volumes → New Volume**, mount path **`/data`**. (If the app later reports permission errors writing `/data`, add the variable `RAILWAY_RUN_UID=0`.)
5. **Variables**: add every production variable from section 2: `MIEL_ENV=production`, `NEXT_PUBLIC_SITE_URL`, `DATABASE_PATH=/data/miel.db`, `AUTH_SECRET`, and `SITE_MODE=maintenance` while the shop is not ready (see "Before launch"). Mail variables can wait. Generate `AUTH_SECRET` with a password manager or `openssl rand -base64 48`, and keep a copy outside Railway.
6. **Networking → Generate domain** (a temporary `*.up.railway.app` address), then **Custom domain** → your final domain. Create the DNS record Railway shows at your registrar (a `CNAME`; for a bare domain the `ALIAS`/`ANAME` or A record it lists). HTTPS is automatic once DNS resolves.
7. Set `NEXT_PUBLIC_SITE_URL` to the **final** domain before the build you go live with.
8. **Settings → Deploy**: confirm start command `npm start`, health check `/api/health`, config from `railway.json`.
9. Deploy. The first start creates `/data/miel.db`, applies the migrations and loads the products, delivery zones and content from `config/*`. The deploy goes live only when `/api/health` returns 200.
10. **Create the owner** (once): Railway → service → **Shell** (or `railway ssh`), then
    ```bash
    npm run create-owner -- --email you@example.com --name "Your Name"
    ```
    It emails a one-time link (valid 48 h). **With no email configured it prints the one-time link in the terminal instead** (a link, never a password), and you open it yourself. It never accepts, shows or logs a password. Open the link, choose your password, sign in at `/admin/login`, and turn on two-factor in **My account** (save the recovery codes). Everyone else is invited from **Settings → Team**.
11. In the admin: **Inventory** (starting stock; everything starts at 0, so nothing can be sold yet), **Shipping & delivery** (the flat delivery fee, default $5), **Settings → Store details** (real WhatsApp number, notification email).
12. Work through "Before launch" (section 8), then the go-live test (section 9).

## 4. Who can do what

| | Staff | Manager | Owner |
|---|---|---|---|
| Orders, customers, inventory | ✅ | ✅ | ✅ |
| View products | ✅ | ✅ | ✅ |
| Edit products, discounts, shipping, content, marketing, analytics | ❌ | ✅ | ✅ |
| CSV exports | ❌ | ✅ | ✅ |
| Delete (images, testimonials) | ❌ | ❌ | ✅ |
| Settings, team, security, backups | ❌ | ❌ | ✅ |

There is no database-level security: the database file is only reachable from server code, so these checks, made on every page, action and API route (and again at the front door, `proxy.ts`), **are** the access control. A test fails if an action is added without being classified.

## 5. Sign-in, sessions, 2FA

### Adding team members: two ways (owner only)

**1. Add member (direct, works without email).** **Settings → Team → Add member**: name, email, role (staff or manager; owner needs you to type `CREATE OWNER` to confirm). The account is **active immediately** with a **generated temporary password** (20 random characters) shown **once** on screen with a Copy password button and a warning that it will not be shown again. You never type or choose it, and only its argon2id hash is stored. Hand it over in person or through a private channel. What the member must do:

1. **First sign-in:** they enter their email and the temporary password, and are taken to **Choose your own password** (12+ characters, letters and numbers, different from the temporary one). Until they do, no admin page, action or API opens for them (and they cannot preview the hidden storefront). Their other sessions end when they save.
2. **Then two-factor enrolment is forced** (authenticator app plus 10 recovery codes), even if you have not required 2FA for everyone. Again nothing else opens until it is done.
3. After that they are a normal member: password, then authenticator code at every sign-in, 12-hour idle timeout, their role's permissions.

The temporary password **expires after 48 hours if unused**: sign-in then fails with the usual "Wrong email or password." On **Settings → Team** a member who has not chosen a password yet shows "Temporary password pending" (or "expired") and a **Regenerate temporary password** button: it makes a new one, kills the old one and every session of that person, and is shown once again. Regenerating is not offered for members who already chose their own password (use **Send reset link** for those). Creating members and regenerating passwords share a limit of 10 per hour per owner. Every creation and regeneration is in **Settings → Activity** (who, whom, role, time; never the password). Nobody can give a role higher than their own, and only the owner can add members.

**2. Invite (by email or link).** Unchanged: the person gets a single-use link (48 h), chooses their own password and signs in; with email not configured the owner copies the link from the screen. Use it when you would rather never see a password at all.

* Email + password (argon2id). Accounts exist only when the owner creates them, in one of two ways (below): an invitation link, or Add member with a temporary password. No public sign-up exists anywhere.
* Sessions live in the database; the cookie is `HttpOnly`, `Secure` in production, `SameSite=Lax`. They end after **12 hours without activity** (7 days at most). **My account** lists active sessions and has "Sign out everywhere"; changing your password signs your other devices out.
* **Two-factor**: authenticator app (TOTP) with 10 one-time recovery codes. The owner can require it for everyone (**Settings → Security**). Lost phone: use a recovery code, or the owner removes the setup under **Settings → Team → Reset 2FA**.
* Failed logins, resets, invites and wrong 2FA codes are rate limited (stored in the database, they survive restarts) and written to the audit log with hashed emails and IPs. **Settings → Activity** shows logins, role changes, invites, exports, backup downloads and every destructive action.
* Password reset: **Forgot password** emails a one-hour link; using it signs out every old session.

## 6. Backups and restore

* **Nightly** (around 03:00 Beirut, or at once if the last one is older than 24 h) the app takes a consistent snapshot with SQLite's online backup API, checks its integrity, and keeps the **newest 14 plus the newest of each of the last 8 weeks** in `/data/backups`. `/api/health` reports the age of the newest one. **Settings → Backups** shows them and has **Back up now**.
* **Download backup** (owner only, **Settings → Backups**): a zip with the database snapshot and every uploaded image. It holds all customer data: keep it private. Each download is in the audit log.
* **Off-site copy (optional but recommended)**: set `BACKUP_S3_BUCKET`, `BACKUP_S3_ACCESS_KEY_ID`, `BACKUP_S3_SECRET_ACCESS_KEY`, `BACKUP_ENCRYPTION_KEY` (and `BACKUP_S3_ENDPOINT` for non-AWS storage such as Cloudflare R2 or Backblaze B2). Every nightly backup is encrypted with AES-256-GCM and uploaded as `<prefix>miel-….db.enc`. Without the encryption key nobody, including the bucket owner, can read them. Customer data never goes into git.
* **Restore** (stop the app first so nothing is writing):
  1. Railway → service → scale/stop the deployment (or **Remove** the latest deployment) so it is not running.
  2. Open a shell on the service (the volume must be attached) and run
     ```bash
     npm run restore -- /data/backups/miel-YYYYMMDD-HHMMSS.db --yes
     ```
     It also accepts the `.zip` from "Download backup" (restores the images too) and `.db.enc` off-site files (needs `BACKUP_ENCRYPTION_KEY`). The backup is integrity-checked **before** anything is touched, and the current database is saved first as `backups/pre-restore-<time>.db`.
  3. Start the deployment again and check `/api/health`.
* A copy is also saved automatically before any database migration (`backups/pre-migration-<time>.db`).

## 7. Email (invites, resets, order alerts)

Mail goes through one small adapter, and **email is optional until you configure it**. With no mail variables set:

* the app builds, starts and serves normally; `/api/health` stays 200 and reports `"mail": "not_configured"`; the server logs one startup warning (no secrets);
* every skipped message is recorded in the audit log as `email_not_sent` (subject only: no address, no body);
* the admin shows the banner **"Email is not configured yet"**;
* **invites and password resets show a copyable one-time link** to the owner (Settings → Team) to hand over by WhatsApp or in person. The link is shown once, works once, and only its hash is stored. **Forgot password** tells people to ask the owner;
* new-order alert emails are skipped without errors.

A mail provider that IS configured but fails (rejected key, network) is still an error, never silent. As soon as you add the variables below and redeploy, everything is emailed automatically and the banner disappears.

**Brevo (default):** create a Brevo account, add and verify your sending domain, create an API key (**SMTP & API → API keys**), and set `BREVO_API_KEY` and `MAIL_FROM` (an address on that verified domain).
**SMTP alternative:** `MAIL_PROVIDER=smtp`, `SMTP_URL`, `MAIL_FROM`.

DNS records at your domain registrar so the mail is not marked as spam (Brevo shows the exact values under **Senders, Domains & Dedicated IPs → Domains**):
* **SPF**: a `TXT` record on the domain that includes Brevo (`v=spf1 include:spf.brevo.com ~all`; if you already have an SPF record, add the `include:` to it instead of creating a second one).
* **DKIM**: the `TXT` (or `CNAME`) record Brevo gives you, usually named `brevo1._domainkey`.
* **Brevo code** (`brevo-code:…` TXT) to verify ownership.
* **DMARC** (recommended): `TXT` on `_dmarc` with `v=DMARC1; p=none; rua=mailto:you@your-domain.com`, then tighten later.
Click **Authenticate** in Brevo after the records propagate (minutes to a few hours).

## 8. Before launch (checklist)

While the shop is not ready, deploy with `SITE_MODE=maintenance`: visitors see "MIEL+ is under development" (HTTP 503, not indexable, `robots.txt` disallows everything), no order can be placed, and you work in `/admin` normally. The admin shows "Storefront is hidden from the public. Set SITE_MODE=live to launch."

When you are ready to launch, in this order:

- [ ] **Domain**: custom domain added in Railway, DNS record created, HTTPS active, and `NEXT_PUBLIC_SITE_URL` is the final `https://` domain (redeploy if you changed it).
- [ ] **Products and stock**: **Inventory** has real starting stock, **Shipping & delivery** has the delivery fee you want (default $5), **Settings → Store details** has your real WhatsApp number, policy texts are written.
- [ ] **Owner and team**: owner account created, two-factor on (recovery codes saved), teammates invited.
- [ ] **Email** (recommended before launch, not required): `MAIL_FROM` + `BREVO_API_KEY` (or SMTP) set, the sending domain verified in Brevo, **SPF**, **DKIM** (and DMARC) records added at your DNS provider and shown as authenticated (section 7). The "Email is not configured yet" banner disappears after the redeploy.
- [ ] **Backups**: **Back up now** works, off-site copy configured if you want one.
- [ ] **Test order** in maintenance mode: place it by hand from **Admin → Orders → New order** (the public checkout is closed), move it through the statuses, cancel it, check stock came back.
- [ ] **Set `SITE_MODE=live`** (or delete the variable) in Railway and restart. The storefront opens; the admin banner disappears.
- [ ] **Go-live test** on the public site (next section), then cancel the test order.

**Previewing the hidden storefront:** while `SITE_MODE=maintenance`, sign in at `/admin/login` (any role) and open the site address in the same browser: you see the real storefront, cart and checkout, with a bar "Preview mode: only you can see this." on every page. Visitors and anyone signed out still get the under-development page. No real order can be placed by anyone. As an admin you can place a clearly marked **TEST order** only: the checkout button says PLACE TEST ORDER and stays disabled until you tick "This is a test order". A test order takes real stock (cancel it in **Admin → Orders** to put it back), shows a TEST badge, is not counted in sales or statistics, and sends nothing to WhatsApp or email. The site tracking and abandoned-checkout capture stay off in preview.

To take the shop offline again at any time: set `SITE_MODE=maintenance` and restart. Orders already placed are untouched.

## 9. Go-live test (do this once, on production)

1. `https://your-domain/api/health` shows `{"status":"ok","db":"ok","volume":"writable",…}`.
2. On your phone open the store, add a box, check out with your own number. WhatsApp opens with your message; the order shows in **Admin → Orders** as **#1001** within seconds (bell, toast and soft sound) and **Inventory** dropped by one.
3. Move it through the statuses, mark the COD collected, then place and **cancel** a second one: stock is restored.
4. **Settings → Team**: invite someone (the email arrives, or, with no email set up yet, copy the one-time link; it works once). **Forgot password** works once email is configured.
5. **Settings → Backups → Back up now**, then **Download backup**.

## 10. If something fails

| Symptom | What to do |
|---|---|
| Deploy fails the health check | Railway keeps the previous deployment running. Open the deploy logs: a missing variable, a failed migration (`Migration … failed and was rolled back`) or a read-only volume is named there. Fix and redeploy; roll back from **Deployments → older deploy → Redeploy** if needed |
| A migration failed | The server refuses to start rather than run on a half-migrated database; the failed migration was rolled back and a copy of the database was saved before it (`/data/backups/pre-migration-…`). Fix the migration, redeploy |
| Volume is full | Delete old exports or enlarge the volume (Railway → Volumes). Check `/data/backups` size: it keeps at most ~22 snapshots |
| Volume lost or corrupted | Create a new volume at `/data`, then restore the newest backup (section 6; use the off-site copy if the local ones are gone). Orders after that backup have to be re-entered from WhatsApp |
| Bad deploy | **Deployments → previous → Redeploy**. Database migrations are forward-only: if a new migration ran, restore the `pre-migration` copy or follow the fix-forward instructions in the release notes |
| Nobody can sign in (lost owner) | In the Railway shell, `npm run create-owner` refuses while an owner exists. Ask another owner to **Reset 2FA / send a reset link**, or restore a backup |
| `/api/health` 503 | The database did not answer or the volume is not writable. Check the Railway volume is attached at `/data` and `DATABASE_PATH` is `/data/miel.db` |
| Emails not arriving | First check the admin banner: "Email is not configured yet" means no mail variables are set (links are shown in the admin instead). Otherwise check `BREVO_API_KEY`, `MAIL_FROM` and the SPF/DKIM status in Brevo; the logs show `email provider refused…` |
| The public site shows "under development" and you did not expect it | `SITE_MODE=maintenance` is set in Railway. Set it to `live` (or delete it) and restart |

## 11. Demo data and order numbering

* Demo rows are identified only by `is_demo = 1`. `npm run purge-demo` is a dry run; `npm run purge-demo -- --confirm` backs every row up to `/backups/<timestamp>/*.csv` and then deletes them. Anything marked demo but linked to a real order is **listed and skipped**. If no orders remain, the counter is reset so the next order is #1001.
* `npm run seed-demo -- --yes` creates fake data for staging only; it refuses to run when `MIEL_ENV` is not `staging` or `development`, or the Railway environment is `production`.

## 12. Quality gate

`npm run verify` = typecheck → lint → unit → integration → production build → end-to-end tests. The integration tests run on a real temporary SQLite database (including 50 concurrent orders against 10 in stock, with exactly 10 succeeding, also across 4 separate processes). The end-to-end tests build the app, start it with `npm start` exactly as Railway does, and use the real storefront and admin in a browser: checkout, live alert, order lifecycle, cancel, discount, manual order, concurrent editing, exports, roles, invites, 2FA, password reset, uploads, backups, health, and the security checks. Not covered automatically: email delivery with your real Brevo account and DNS, and Railway's own network layer: use the go-live test (section 9) after deploying.

## 13. Key rotation

* `AUTH_SECRET` leaked: change it in Railway and redeploy; everyone must re-enrol two-factor (the old secrets can no longer be decrypted), and use "Sign out everywhere".
* `BREVO_API_KEY` leaked: revoke it in Brevo, create a new one, update Railway, redeploy.
* A team member's account compromised: **Settings → Team → Deactivate** (their sessions end immediately), then review **Settings → Activity**.

## 14. Product photos

Each flavour has three cut-outs (carton front, angled carton, sachets) and its gallery scenes (RED BURN: the sachet macro; GOLD and CREATINE: three scenes). The pipeline, for a new or replaced photo:

1. Put the big original (4:5 portrait PNG/JPG) in `./incoming-images/` (git-ignored: 25 MB originals are never committed).
2. `node scripts/ingest-image.mjs incoming-images/<file> <slug> <slug>-<kind>`, for example `... gold gold-gallery-1` (cut-outs: trim, 2000 px tall max, transparent webp under 300 KB; gallery: 1080 x 1350 under 250 KB). This writes the source `assets-src/<slug>/<name>.webp` (2000 px tall, like the RED BURN sources, a few hundred KB).
3. `npm run images` makes AVIF + WebP at 480/768/1080/1600 (never upscaled), the blur placeholders (`config/photos.generated.ts`) and keeps explicit width/height. It does not change the other products' files.
4. List the photo in the product's `images` array in `config/products.ts` (the cut-outs `carton`, `carton-angle`, `sachets`, then the scenes `extra`; each with a specific alt text that describes only what is visible, e.g. "RED BURN carton, 12 sachets"). Before installing, check the printed text on the image against the lists in `docs/MEDIA.md` (the square brackets in `NET WT [264 G]` are correct).
5. Delete `./incoming-images/`.

An **existing** database picks up photos and glow colours added to `config/products.ts` once, at the next start, only for a product that has no photos yet (and only if its glow colour was never changed). After that the admin owns them: a photo you delete or reorder never comes back. A new database gets everything when it is first created.

**Carton packaging update (existing databases).** At the first start after this release, `syncCartonPackaging` (`lib/seed.ts`, once per product, remembered in `settings` key `config_sync_cartons`) does exactly this and logs one line per change (`[miel] carton packaging sync: ...`):

- Photo rows that still point at the old pouch files (`/images/products/<slug>/<slug>-pouch-hero`, `-flat-lay`, `-sachet-open`, `-ingredients`) are deleted and replaced by the carton photos of `config/products.ts` (carton front, angled carton, sachets, gallery scenes), which go first. Photos you uploaded in the admin stay, after them. A product whose old photos were already replaced in the admin is not touched.
- RED BURN text that still equals the old seeded value is updated: flavour "Pomegranate + beet" becomes "Beetroot", the old description, the first FAQ answer and the "POMEGRANATE + BEET" flavour fact lose the pomegranate; the ingredients are filled in only while the field is empty. Anything you edited is left alone.
- The fact label "Sachets per pouch" becomes "Sachets per box" on every product; a missing share image (og:image) is set to `/images/og/<slug>.png`.

### 14b. Photos in the admin, the Media library and image health

**Who:** owner and manager. **Where:** Admin > Products > (a product) > **Photos**; Admin > Storefront > **Media library**; Admin > Storefront > **Hero slideshow**; the **Image health** card at the top of the Dashboard.

- **Product photos.** Add one or many pictures (choose, drop, or "Take a photo" on a phone; each shows its own progress). Per photo: alt text (required), role (carton front, angled carton, sachets, or gallery scene), label, focal point (tap the picture), **Replace** (keeps position and alt text), **Remove** (asks first), **Swap with**, up and down buttons (drag works on a computer) and **Set as primary**. The **first photo is the primary one**: it is on the lineup cards, the collection page, the menu, the cart, the order page and the share picture. Nothing changes on the store until you press **Save photos**; the preview under the list shows the product page gallery and the lineup card at phone (390) and desktop (1100) width from your draft. Warnings (never blocking): a gallery scene should be 4:5 and at least 1080 px wide; a carton or sachets cut-out must be transparent and 1000 px or more tall. If someone else saved first you are told to reload.
- **Where the files live.** Uploads are made into AVIF and WebP at 480, 768, 1080 and 1600 px (never upscaled, EXIF removed) and stored in the **uploads** folder next to the database file (`/data/uploads` in production, the Railway volume), so they survive every deploy and restart. **You do not need to do anything on Railway** as long as the volume is mounted at `/data` and `DATABASE_PATH` points into it (it does today: `/api/health` reports `volume: writable`). The backups (`/data/backups`, owner download) contain the database; the uploads folder is on the same volume, so snapshot the volume too if you want the pictures in a backup.
- **Media library.** Every picture, where it is used, and **Replace everywhere**: pick a new file and it takes the place of the old one in every product photo, hero slide and gallery picture, keeping alt text and positions. Filters: in use, unused, broken.
- **Hero product size.** All slides use the same product box, so every carton is the same size. In the slide editor, **Product size** (80 to 120%), **Move left / right** and **Move up / down** (-30 to 30%) fine-tune one slide with a live preview; **Reset size** returns to the standard (100%, 0, 0). Leave them alone to keep the three slides identical.
- **Hero slideshow.** Each slide's background, phone background, product image and sachets image can be replaced, removed or picked from the pictures already on the site; **Swap with sachets** swaps the product image and the sachets image, **Swap backgrounds** swaps the desktop and phone backgrounds.
- **Image health.** The dashboard checks that every picture a record points at exists. A list means something is broken: click an entry to fix it. "Optional picture slots are empty" lines are normal (the site uses a fallback).
- **If a picture still fails for a visitor** the site shows a dark panel with the product name instead (after one automatic retry), never a broken-image icon or the alt text.
- **The saved slideshow and the carton update.** Saving the hero slideshow stores a copy of the default slides. At the first start after the carton release, `syncHeroSlideshow` replaced the picture paths and alt text of default slides that still pointed at the deleted pouch files (product -> angled carton, sachets, old default tilt, old default background) and left headlines, text, buttons, positions, colours and order alone; it logs `[miel] hero slideshow sync: ...` and writes an audit entry (`hero_slides_migrate`).

## 15. Influencer affiliates

Admin: **Marketing → Affiliates** (`/admin/affiliates`, owner and manager). Public: `/ambassadors` (apply) and `/partner/<private link>` (read-only stats for one affiliate).

- **Nothing to set up.** The tables arrive with migration `0005_affiliates.sql` at the next boot (additive: no order is touched). There are no new environment variables and no scheduled job.
- **Rules live in `config/affiliates.ts`:** defaults (15% commission, 10% off for followers), tier thresholds (Athlete at 10 delivered orders, Ambassador at 30) and the tier commission rates, and the 14-day approval delay. The Athlete (20%) and Ambassador (25%) rates are placeholders for you to confirm; change them there. An upgrade only changes orders placed afterwards.
- **A code** is uppercase letters and numbers (3 to 20), unique, and shares one namespace with discount codes. At checkout it is case-insensitive, valid only while the affiliate is **active**, one code per order, and an affiliate cannot use their own code (same phone number). Discount = % of the products subtotal; commission = % of the discounted products subtotal; delivery is never included.
- **Commission lifecycle:** `pending` at checkout → `approved` 14 days after the order is **delivered** (applied automatically whenever an affiliate page is opened or a payout is recorded) → `paid` when included in a payout. `void` when the order is cancelled or returned. A commission that was already paid is never changed afterwards.
- **Record payout** (affiliate page) pays every approved, unpaid commission of that affiliate in one step and keeps the payout history. Pay the person yourself (Whish, cash, bank), then record it.
- **Private stats link:** each affiliate has a random link (`/partner/...`) shown on their page in the admin. Anyone with the link can see their numbers (no customer data), so send it to them privately. It is not indexed and is disallowed in `robots.txt`.
- **Applications:** `/ambassadors` stores to the Applications inbox (honeypot, minimum fill time, 3 per hour per connection, duplicate handle check). Approving creates an affiliate with a generated code you can change.
- **Export:** Affiliates page → Monthly export → CSV of that month's affiliate orders and commissions (owner and manager).

### Affiliates in the admin (menu, pages, personal link)
- **Menu:** "Affiliates" sits right after Orders (owner and manager). It has four pages: Overview (`/admin/affiliates`: sales, commission pending / approved / paid, top 5 this month), Affiliates (`/admin/affiliates/list`: search, status filter, Add affiliate), Payouts (`/admin/affiliates/payouts`, with a CSV by month) and Applications (`/admin/affiliates/applications`, with the number of new ones as a badge here and on the menu item). An affiliate's own page is `/admin/affiliates/<id>`.
- **Personal link:** each affiliate page shows the code and a link `https://<your domain>/?ref=CODE` (the domain comes from `NEXT_PUBLIC_SITE_URL`). Opening it remembers the code for 30 days and fills the discount field at checkout; the server still checks it exactly as if it had been typed (active affiliate, valid code).
- **Orders:** the Orders list shows the affiliate, code, discount and commission with its status, can be filtered by affiliate, and the CSV has those columns.

## 16. Ambassador program

**Public:** `/ambassadors` (program page + application form with terms), `/ambassadors/terms`, an optional banner on the home page (Ambassadors > Settings). **Private portal:** `/ambassador/login` (the old `/partner/<token>` links redirect there). The portal is noindex, never cached and disallowed in robots.

**Approve and invite (Ambassadors > Applications):** "Approve and send invite" creates the account, a starter-kit request and a 7-day one-use invite link. The admin shows the link with a Copy button and a "Send on WhatsApp" link (pre-filled message). Email is sent only if mail is configured (`MAIL_FROM` + `BREVO_API_KEY` or `SMTP_URL`); otherwise it is skipped silently and you send the link yourself. The ambassador sets a password (12+ characters) and accepts the terms (version and time are stored). Forgot password: open the ambassador's page and press "Password reset link" (valid 24 hours, one use), then send it to them.

**Settings (Ambassadors > Settings, owner and manager):** level names, delivered-order thresholds, commission rates, perks, follower discount (applies to NEW ambassadors), hold period (days after delivery before a commission is approved), minimum payout (default $20), automatic level upgrades (off by default: the ambassador page shows an Upgrade button), home banner and the terms text. Saving changed terms raises the version and every ambassador must accept again at their next login. **Have a lawyer review the terms text before you rely on it.**

**Money flow:** an order placed with a code or personal link stores the ambassador, the source (code/link), the discount and the commission (a percentage of the discounted PRODUCTS subtotal, delivery excluded). The commission is pending, approved `hold` days after delivery, void when the order is cancelled/refused/returned, and paid by a payout. Mission bonuses are approved by the team and paid with the next payout. An ambassador asks for a payout from the portal when their available balance reaches the minimum and payout details are on file; the team pays on the ambassador's page ("Record payout"), which marks the request paid and notifies them. A request can be declined with a reason.

**Missions, kits, content:** Missions (create, end, review proofs: approve credits the reward, reject needs a note), Kits (starter kits and the monthly free box for Athlete and above: requested, shipped, delivered), Content (resources: files or links; announcements: each notifies every ambassador), Reports (sales by ambassador and month, CSV).

**Privacy:** an ambassador sees only their own data; customers appear as FIRST NAME only, no phone, address or email. Link visits are a daily count per ambassador with no IP or cookie id. Proof screenshots are stored on the volume (`/data/ambassador/proofs`) and served only to the owner and the team.

**Launch checklist:** set `SITE_MODE=live` when you open the store; configure email if you want invites mailed; review terms, rates, perks and the minimum payout in Settings.

## 17. Checkout, orders and the Ambassadors page

**Customer flow:** cart drawer, then `/checkout` (one page, no account), then `/order/<private link>` with the order number (MP-1001), the items, the address, a cash-on-delivery message and a WhatsApp button prefilled with the order number. The WhatsApp number is the one in Settings > Store.

**Delivery fee:** ONE flat fee for every order in every region, default $5.00. Change it in Settings > Shipping & delivery ("Delivery fee"); it is read by the server for every quote and order, and shown in the cart, at checkout, on product pages, in the home FAQ and on the confirmation page. Orders already placed keep the fee they were created with. **Free delivery** (unchanged): each zone still has a free-delivery line ("Free over", shown under "Free-delivery lines"); when the products of an order, after any discount, reach the line of the customer's area, delivery is free instead of the flat fee. Every governorate is delivered to.

**Payment:** cash on delivery is the only method. It can be paused in Settings > Store (cod_enabled), which pauses online ordering. Online methods are added in `lib/payments.ts` without changing the checkout screen.

**Orders (admin):** Orders list with counts per status, a badge on the menu for new orders, search by MP number, name or phone, filters by status and date. The order page: status buttons, internal notes, WhatsApp button, packing slip and invoice, and the full change log. Statuses: new, confirmed, packed, out for delivery, delivered, cancelled, refused, returned. Cancelled, refused and returned give the stock back exactly once. Stock per flavour is edited in Inventory (low-stock warning there).

**Email:** the order confirmation to the customer is sent only if they typed an email and mail is configured (`MAIL_FROM` plus `BREVO_API_KEY` or `SMTP_URL`); otherwise nothing is sent and nothing fails. You see new orders in the admin immediately (live bell and the Orders badge).

**Ambassadors page:** public `/ambassadors` shows only the application form. Applications arrive in Ambassadors > Applications with the WhatsApp number and an Open WhatsApp button. Approve only changes the status; after you spoke to them press Create account / send invite to make the account and the invite link (you send it yourself).

## 18. Lebanon locations and the optional Google Maps pin

**Data:** checkout uses 8 governorates, 26 districts and 2708 regions from official open data (HDX: COD-AB boundaries by the CDR, and the Central Administration of Statistics settlements list), stored in the `locations` table and loaded by migration 0010. Nothing is fetched at runtime. The validation report (counts per governorate and district) is `docs/LOCATIONS-REPORT.md`. To rebuild it from the sources: `npm run locations` (it downloads the two files into `data-src/`; if your network cannot reach data.humdata.org, download them by hand and save them as `data-src/admin_boundaries.xlsx` and `data-src/localities.xlsx`).

**Admin > Settings > Locations:** search any place in English or Arabic, rename it (orders already placed keep the old name), hide or show a district or region (hidden places are not offered at checkout, for places you do not deliver to; a district with no visible region is not offered either), and add a region the official list is missing. The page shows how many regions each district has. Delivery stays a flat fee everywhere.

**Orders:** each order saves the governorate, district and region (ids and names). The Orders list filters by governorate and district (orders placed before this feature are matched by the names they were saved with); the order page shows the location and an "Open in Google Maps" button that searches the full address text (no key needed).

**Optional Google Maps pin (off by default):** set the environment variable `GOOGLE_MAPS_API_KEY` in Railway and redeploy (or restart). The checkout then shows an optional "Pin your location" step: search (Places Autocomplete, Lebanon only) or tap the map; the latitude, longitude and a map link are saved on the order and shown to the team on the order page. It is never required, and without the key nothing of it exists. In Google Cloud Console (a project with billing): 1) enable **Maps JavaScript API** and **Places API (New)**; 2) create an API key; 3) under *Application restrictions* choose *Websites (HTTP referrers)* and add your domain, for example `https://your-domain/*` (and the Railway domain while testing); 4) under *API restrictions* restrict the key to those two APIs; 5) set a budget alert. The key is visible in the browser by design, so the referrer restriction is what protects it. Place data is never copied or cached by the site.

**Type-to-search and aliases (migration 0011):** checkout has one "Type your area" box that searches every region by any name or spelling, English or Arabic, in the browser (the index downloads once, about 100 KB compressed, and is cached). Each region keeps its official name for display; other spellings are aliases (edit them in Admin > Settings > Locations; one per line). Editing any location publishes a new index version automatically.

**Unlisted areas:** when a customer cannot find their area they type its name and pick the district; the order is placed normally and the text is kept. Open Admin > Settings > Locations > Unlisted areas: "Approve as new region" adds it for everyone at once, "Merge as an alias" attaches the spelling to an existing region of the same district. Orders already placed are linked to the region you choose. "Dismiss" keeps the order text and removes it from the queue.

**Rebuilding the list:** `npm run locations:v2` regenerates migration 0011, `docs/LOCATIONS-V2-REPORT.md` and the CSVs in `docs/locations-v2/` from the HDX, OpenStreetMap (Overpass) and GeoNames sources. Check `fuzzy_merges.csv` and `low_confidence.csv` before shipping a new build. Never edit an applied migration: add a new one.

**Licences:** OpenStreetMap data is ODbL (credit "Map data © OpenStreetMap contributors"), GeoNames is CC BY 4.0, HDX COD-AB is CC BY-IGO and the CAS list CC BY. The credit is in the footer and on /credits.

## 19. Hero slideshow (Admin > Storefront > Hero slideshow)

The first section of the home page is an editable slideshow (owner and manager, permission `content.manage`). Up to six slides: a giant two-line headline behind a large tilted carton, one short line, one pill button, optional fact pill and optional second sachet image; background image (desktop, optional 4:5 phone version) or looping video with poster, flavour overlay (RED BURN, GOLD, CREATINE, DARK) and its strength. Settings: autoplay (3 to 12 s), fade or slide, arrows, dots.

- **Defaults:** until someone saves, the page shows three built-in slides (RED BURN, GOLD, CREATINE) made at request time from the product photos, the lifestyle images in `public/media` and the approved copy (so `COPY_CLAIMS=off` switches their wording to the facts-only fallback). Nothing is written to the database for the defaults, so a deploy can never overwrite an edited slideshow. The editor shows the defaults as the starting point; Save creates the record (`pages_content` key `hero_slides`, saved with stale-save protection, audited as `hero_slides_update`). If every saved slide is disabled the defaults show instead of an empty hero.
- **Uploads** (`/admin/api/hero-upload`, `lib/hero-storage.ts`): JPG/PNG/WebP up to 8 MB, EXIF removed, transparency kept. Backgrounds become 1920 px wide (WebP quality lowered until it is under 300 KB), phone backgrounds are cropped to 1080x1350 (under 250 KB), cut-outs up to 1080 px (under 300 KB), each with AVIF as well. Videos: MP4 or WebM up to 12 MB, stored as `hero-<uuid>.mp4|webm` and served with Range support by `app/uploads/[file]/route.ts`. Files live on the volume (`DATA_DIR/uploads`), not in git. Files a saved record no longer uses are deleted.
- **Rules:** a headline and a button are required on an enabled slide; text limits are 22 letters per headline line, 90 for the bottom text, 24 for the button; the same banned-word and scarcity rules as `tests/unit/copy.test.ts` (`config/copy-rules.ts`) block a save. Links must start with `/` or `https://`.
- **Storefront behaviour:** the first slide is the LCP image (the only explicit preload), the others load only when near; one enabled slide shows no arrows, dots or autoplay; autoplay never runs with reduced motion and pauses on hover, keyboard focus, touch, a hidden tab, off-screen and with the pause button; arrow keys and swipe work; videos start only on an active slide after the first interaction (phones) or 1.5 s (desktop), never with reduced motion or data saver.

### Hero slideshow on phones (layout, focal point, pictures)

- **Layout** (`components/hero/SlideLayout.tsx`, CSS in `app/globals.css`): below 1024px wide in portrait the slide is a stacked column, never an overlap: top bar, headline (30 to 44px, the second line smaller and allowed to wrap), the carton in its own box (`object-fit: contain`, 72% of the width, at most 80% and 460px, never cropped), then the text, the full-width 56px button and the dots; sachet overlapping a corner of the carton, on screen. The slide is about 78svh (520 to 760px) but never shorter than that content (so the carton is not squeezed); on a 640px-high phone the carton gives way to about 57% so the button still fits. Landscape phones (500px high or less): two columns, text left, carton right, the slide is the screen. Wider screens keep the overlapping desktop composition. Arrows are 48px hit areas (44px circles) at the sides, never over the carton; swipe keeps vertical scrolling (`touch-action: pan-y`). Tests: `tests/e2e/hero-phone.spec.ts` (every slide at 360x640, 390x844, 412x915, 768x1024 and 844x390: carton whole inside the screen, text and button not over it, button above the browser-bar area, CLS).
- **Focal point:** every slide has `focal` (percent from the left and top, default 50/50). It sets `object-position` of the background on every screen size, so a crop keeps what matters. The editor has a picker (click, drag, arrow keys or sliders).
- **Pictures:** the phone background (4:5, 1080x1350) is used below 1024px in portrait when the slide has one; otherwise the desktop background is cropped around the focal point. Uploads become WebP and AVIF at 480, 768, 1080, 1440 and 1920 px (phone and cut-out pictures up to 1080), served with `srcset`/`sizes`; the first slide is eager and high priority, the others lazy. The editor warns (never blocks) when a picture is too small, the wrong shape, or a cut-out has no transparent background. The two previews in the editor are the real slide component in iframes of the real device width.

## 20. Side menu and footer links

- **Links:** `config/nav-links.ts` has the defaults (SHOP `/#shop`, FAQ `/#faq`, BECOME AN AMBASSADOR `/ambassadors`). Admin > Marketing > Content > "Menu and footer links" (owner and manager, `saveNavLinks`, stale-save protected, audited as `content_nav_links`) saves the list as `pages_content` key `nav_links`: each link can be renamed, pointed elsewhere (a path or https address), reordered, hidden, and shown in the menu, the footer's Company column or both (at most 8; the banned-word and scarcity rules of the storefront apply). Nothing is stored until somebody saves, so the defaults can never overwrite an edited list. SHOP and FAQ also have their own footer columns; links with "footer" on show under Company.
- **Product cards in the menu** (`components/Header.tsx`): for each product (RED BURN, GOLD, CREATINE, the lineup order) the carton packshot of the product record (the same first gallery image the product page shows; database or config), as a 480px WebP, on a panel tinted with the flavour colour (4:5 box, `object-fit: contain` with padding, a dark gradient while it loads), the name, the three-word descriptor and the price. The old lifestyle photos are no longer used here (their media slots are unchanged).
- **Why the pictures used to be late:** the menu only mounts its cards when it opens, so on a cold phone connection the images started downloading at that moment (and were large 16:9 lifestyle photos). Now `HeaderBar` fetches the three thumbnails at the first idle moment after the page has hydrated (after the first paint, low priority so the hero image keeps the bandwidth) and the cards load them lazily inside the open menu (eager images would become preload hints that compete with the hero). Test: `tests/e2e/menu.spec.ts` opens the menu right after load and fails if a product image is not loaded, is not the product's first gallery image, is out of order, or the Ambassador link is missing.

## 21. Collections (THE LINEUP)

- **The page:** `/collections/the-lineup` lists every product that is shown in the collection, in the admin order (default: the product list order, RED BURN, GOLD, CREATINE). The old `/shop`, `/products` and `/collections` addresses redirect to it permanently (308), so old links and bookmarks keep working. It is also in the sitemap (and, like every public page, hidden and noindex in maintenance mode).
- **Admin:** Admin > Storefront > Collections (owner and manager, `saveCollections`, record `pages_content` key `collections`): title, URL handle (lowercase letters, numbers, dashes; unique), supporting line, SEO title and description, and for each product Shown / hidden, drag to reorder or Up and Down (phones). Add a collection (at most six) or delete one; THE LINEUP itself cannot be deleted. Saves are stale-protected, audited (`collections_update`) and revalidate the store, so a change shows at once. Wording is checked against the storefront rules (no medical claims, offers or scarcity).
- **Nothing is written for the default:** until somebody saves, THE LINEUP is built at request time from the products (all shown, product order, wording from `config/copy.ts`, block `collection`). A deploy can therefore never overwrite an edited collection. After a save, a product added to the store later is appended at the end and shown (marked New in the editor) so new products never vanish.
- **Changing the handle of THE LINEUP** moves the page and every link on the store follows (menu, footer, See all products, breadcrumbs, empty cart and checkout, the 404 page, the old redirects); the old default address then answers 404. A saved menu list that still has the untouched old SHOP link (label SHOP, address /#shop) is upgraded to SHOP THE LINEUP automatically; a link the team edited stays as it is.
- **Links:** the menu link (editable with the other menu links, section 20), the menu panel's SEE ALL PRODUCTS, a SEE ALL PRODUCTS button under the home page lineup cards, the footer's Shop column, the empty cart drawer, the empty checkout, the 404 page and the product page breadcrumbs all go to the collection. Single-product buttons still go to their product page.

## 22. Customer order page, QR codes and printed documents

- **Link and token:** every order has a private token (`orders.public_token`, 128 random bits as 32 hex characters, unique index; migration 0014 gives a token to any order without one and a database trigger gives one to every new order). The customer page is `{NEXT_PUBLIC_SITE_URL}/o/<token>` (`app/o/[token]/page.tsx`, data from `lib/order-public.ts`): first name, status tracker with times, items with the carton pictures, prices, delivery fee, total, payment, delivery AREA and a MASKED phone number (`+961 ** *** 859`). It never shows the street address, landmark, note, email, full phone or any other order. Noindex, no-store, rate limited per IP, one generic "Order not found" for any wrong token. TEST orders are labelled TEST ORDER. The confirmation email links to it; the celebration page `/order/<token>` (right after checkout) uses the same token.
- **Maintenance mode:** `/o/...` is on the open list in `lib/site-mode.ts`, so QR codes keep working while the storefront is "under development". Nothing else public opens.
- **Admin order page:** the QR code, COPY CUSTOMER LINK, OPEN CUSTOMER PAGE and REGENERATE LINK (confirm; the old link and every QR printed with it stop working at once; audit `order_link_regenerate`, the token is never logged).
- **Printed documents (`/admin/print`):** logo and tagline at the top, the delivery block (name, phone, address text: no Google Maps URL), and a 29 mm QR code (level M, black on white, vector, quiet zone included) with "SCAN TO VIEW YOUR ORDER" that never splits across a page. No URL is printed as text. Logo and tagline are editable at Admin > Settings > "Printed documents: logo and tagline" (owner; PNG/JPEG/WebP up to 900 KB, stored on the volume as `print-logo-<uuid>.png`). The default is `public/brand/miel-full-print.png`, a dark version of `miel-full.png` made by `node scripts/make-print-logo.mjs` (the original is untouched). Upload an SVG/high-resolution PNG of the dark wordmark there for the sharpest print.
- **If the domain changes:** a QR code encodes the domain that was set in `NEXT_PUBLIC_SITE_URL` when the document was printed. The route does not look at the host name (no host redirect exists), so the old Railway address (`*.up.railway.app`) keeps opening the same page as long as that Railway domain stays attached to the service: add the new domain next to it in Railway (Settings > Networking), do not remove the old one, and change `NEXT_PUBLIC_SITE_URL` (redeploy) so NEW printouts use the new domain. `tests/e2e/customer-order.spec.ts` proves a request with another host name still works.

## 23. QR code = ORDER AGAIN, order tracking and WhatsApp updates

- **Two separate links per order, two separate tokens** (128 random bits each, 32 hex characters, unique indexes; migration 0015 backfilled `orders.tracking_token`, a trigger gives every new order one): the QR code token (`orders.public_token`, page `/o/<token>`) and the tracking token (`orders.tracking_token`, page `/t/<token>`). Neither opens the other's page, and each is regenerated alone in the admin order page ("Regenerate QR link", "Regenerate tracking link": confirm, audited as `order_link_regenerate` / `order_tracking_link_regenerate`, the token is never logged).
- **QR page `/o/<token>`** (`app/(store)/o/[token]/page.tsx`): the printed QR on the invoice and packing slip is labelled "SCAN TO ORDER AGAIN". The page shows the logo, the order number and date, one small status line ("Delivered on 9 December"), the items with the carton pictures, the total and the payment method, TEST ORDER for test orders, and ORDER AGAIN (`components/order/ReorderButtons.tsx`, `app/actions/reorder.ts`): one tap adds the same products and quantities to the cart at TODAY's prices (no coupon is carried over) and opens the cart drawer; a sold-out or no longer sold product is left out and named in a message, the rest is still added. Below: "Choose different flavours" and WhatsApp about this order. No status tracker, no phone, no address, no note. While the storefront is hidden (maintenance) the page still opens, but ORDER AGAIN is not offered.
- **Counters (no personal data):** `orders.qr_scan_count`, `qr_last_scanned_at`, `reorder_clicks`, `reorder_last_at`. A scan is counted once per visitor (a hash of IP and token, never stored) per 10 minutes, and never when a signed-in admin opens the page. They show on the admin order page ("QR scanned 2 times, last on ...; reordered from this page") and as "Reorders from QR" on the dashboard.
- **Tracking page `/t/<token>`:** timeline (Placed, Confirmed, Out for delivery, Delivered, or Cancelled / Refused / Returned) with the time of each step, the items, the delivery AREA, the payment method and the amount to pay on delivery, WhatsApp. **`/track`:** order number + the phone used on the order, one generic answer for any mismatch, 5 failures in 15 minutes lock out the IP and that order number (`app/actions/track.ts`). The confirmation screen right after checkout shows TRACK YOUR ORDER, Copy link and Share on WhatsApp (`wa.me/?text=`, no number); the confirmation email links to the tracking page. All of these are noindex, no-store, rate limited, and stay open in maintenance mode.
- **WhatsApp updates from the admin** (`lib/whatsapp-updates.ts`): "Send WhatsApp update" on the order page and on every row of the orders list opens `wa.me/<customer phone>` with the message for the current status (new, confirmed and packed use the Confirmed template). Templates (Confirmed, Out for delivery, Delivered) are edited in Settings > WhatsApp updates with {first_name}, {order_number}, {tracking_link}; a blank box uses the default in `config/copy.ts`. Nothing is sent automatically, and opening one is written in the order history ("WhatsApp update opened"). Email updates are only a disabled row in Settings. There is deliberately no courier link or courier tracking field.

## 24. Policy pages, contact page and Business details

- **Pages:** `/policies` (index), `/policies/shipping|returns|privacy|terms|cookies|health-safety` and `/contact`, plus any custom page (`/policies/<slug>`). Public, server-rendered, indexable, in the sitemap, in the footer ("Policies" group) and in the side menu, reachable in maintenance mode (`lib/site-mode.ts`). Each shows "Last updated <date>" (set when the text is saved), a table of contents from 4 sections, and a WhatsApp (or Contact) button at the bottom. Checkout shows "By placing your order you agree to the Terms, Shipping and Returns policies" with links under the order button (no checkbox; a link is left out if that page is unpublished).
- **Admin > Policies** (owner and manager; `content.manage`): the list (last updated, Published switch, yellow "DRAFT: review before launch" badge until "Mark as reviewed"), the editor (title, text with a toolbar for heading, bold, bullets, numbered list and link, placeholder buttons, live preview), Save, Reset to default (built-ins only, with confirmation), the last 10 saved versions with Restore, "New page" for custom pages (they appear in the footer and menu when published; a page is hidden with the Published switch, never deleted) and Messages (contact form, read/unread). Text format and safety: `lib/policy-text.ts` (HTML tags are removed on save and again when shown, every piece of text is escaped, links only to http(s), mailto, tel or this site).
- **Placeholders:** `{business_name} {business_address} {contact_email} {contact_phone} {whatsapp} {business_hours} {delivery_fee} {delivery_time} {delivery_areas} {delivery_attempts} {lbp_rate} {return_window} {refund_method} {last_updated}`. Values: Admin > Settings > **Business details** (owner), falling back only to what Store details already hold (name, email, phone, WhatsApp) and the delivery fee from Shipping settings. Nothing is guessed: an empty value hides the whole line on the public page, and the admin shows "Fill in your business details" while a published page uses an empty one.
- **Seeding:** `ensureDefaultPolicies` (`lib/policies.ts`, from the boot sync in `lib/seed.ts`) inserts a default page ONLY when its slug does not exist, so a later deploy never overwrites an edit. The drafts are in `config/policy-defaults.ts`. A text already written in the old Settings > Policy pages box is kept as that page. Review the Health & safety wording against the final packaging and the Ministry of Public Health guidance before launch (see docs/COPY.md).
- **Contact form:** name, phone, message; rate limited per IP, hidden bot field, saved in `contact_messages`, no email is sent. Cookies: the site has optional Google Analytics 4 and Meta Pixel IDs in Admin > Marketing; no consent banner exists. If either ID is switched on, add a consent banner and list the cookies on the Cookies page first.
