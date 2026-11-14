# Deploying TTBooking.in

The site runs on Vercel, and Cloudflare manages the domain's DNS. Server code runs in Mumbai (`bom1` in `vercel.json`), next to the Supabase database (ap-south-1), so page renders and bookings reach the database within the same city.

## 1. Put the code in a Git repository

The project folder is not a Git repository yet. Create one and push it to a private GitHub repository:

```bash
git init
git add .
git commit -m "Initial commit"
```

`.env` is listed in `.gitignore`, so your secrets stay on your computer. Run `git status` before you push and check that no `.env` file appears.

## 2. Create the Vercel project

1. In Vercel, choose **Add New → Project** and import the repository. Vercel detects Next.js; keep the default build settings.
2. Add the environment variables from step 3 before the first deploy.
3. Under **Settings → General → Node.js Version**, choose **22.x**. One of the HTML security packages needs Node 22.12 or newer.
4. Deploy. `vercel.json` already sets the Mumbai region and the email cron.

## 3. Environment variables

Copy the values from your local `.env` unless the note says otherwise, and add them for **Production** (and **Preview** if you use preview deployments).

| Variable | Notes |
|---|---|
| `NEXT_PUBLIC_SITE_URL` | `https://ttbooking.in`, not localhost |
| `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Supabase → Project settings → API |
| `SUPABASE_SERVICE_ROLE_KEY` | Secret and server only. Never add a `NEXT_PUBLIC_` copy |
| `ADMIN_EMAIL` | The admin login email |
| `ADMIN_PASSWORD_HASH` | Run `npm run admin:hash` and paste the value it prints. Do not set `ADMIN_PASSWORD` in production |
| `ADMIN_SESSION_SECRET` | 32 or more random characters, for example from `node -e "console.log(require('crypto').randomBytes(32).toString('base64url'))"` |
| `CRON_SECRET` | 16 or more random characters (same command). Vercel sends it to the cron route automatically |
| `RESEND_API_KEY`, `EMAIL_FROM`, `ADMIN_NOTIFY_EMAIL` | Booking emails. `EMAIL_FROM` must use a domain verified in Resend |
| `NEXT_PUBLIC_GOOGLE_MAPS_KEY`, `GOOGLE_MAPS_SERVER_KEY` | Address search and route distances |
| `NEXT_PUBLIC_CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET` | Image uploads in admin |
| `TURNSTILE_SECRET_KEY` | Leave empty. The booking forms do not show the Turnstile widget yet, so setting this key would block every booking |

## 4. Connect the domain through Cloudflare DNS

1. In Vercel → Project → **Domains**, add `ttbooking.in` and `www.ttbooking.in`, and choose which one redirects to the other.
2. Vercel lists the DNS records to create. In Cloudflare → **DNS**, add exactly those records (usually an `A` record for `ttbooking.in` and a `CNAME` for `www`).
3. Set **Proxy status** to **DNS only** (grey cloud) on both records. Vercel issues the SSL certificate and serves the site from its own CDN. Turning on Cloudflare's proxy adds a second cache in front of it and can cause SSL and caching problems.
4. Add the SPF and DKIM records that Resend gives you to the same Cloudflare DNS, so booking emails do not land in spam.

## 5. Services that check the domain

- **Google Maps:** restrict the browser key (`NEXT_PUBLIC_GOOGLE_MAPS_KEY`) to `https://ttbooking.in/*` and `https://www.ttbooking.in/*`.
- **Resend:** verify `ttbooking.in` before going live.

## 6. Emails and the cron

Booking, enquiry and admin emails are sent right after each action. `/api/cron/email-outbox` only retries emails that failed. Vercel's free Hobby plan runs crons at most once a day, so `vercel.json` runs it daily at 06:30 IST. On the Pro plan you can change the schedule to `*/10 * * * *`.

## 7. Before you announce the site

- Remove `ADMIN_PASSWORD` from your local `.env` and from Vercel. Sign-in uses `ADMIN_PASSWORD_HASH` whenever it is set, so nothing changes, and the plain password no longer sits in any file.
- Supabase's free plan keeps no backups. On the Pro plan, daily backups are on by default; or export the database regularly from the Supabase dashboard.
- Give each blog post and SEO page a main search phrase and a main image. The editors score every page out of 100, and 90 or more is the target before publishing.

- Admin → Settings: replace the placeholder phone number (+91 00000 00000) and street address.
- Replace or remove the sample testimonials and sample partner logos.
- Delete the test bookings and enquiries named "Test Booking".
- Publish fare rules for the vehicles that still show "Rates on request".

## 8. After the first deploy

- Open the home page, a fleet page, a vehicle page, the booking flow and `/admin/login` on the live domain.
- Make one test booking and check that the customer and admin emails arrive.
- Add the site to Google Search Console and submit `https://ttbooking.in/sitemap.xml`.
- Run PageSpeed Insights on the home page and a fleet page.

Photos in `public/images/hero/` are listed at build time, so redeploy after adding or removing one.
