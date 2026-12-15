# Launch checklist

How to take the site from the coming soon page to public. Written 2026-12-11. Until launch,
`COMING_SOON=true` in the Vercel Production environment shows the landing page to everyone,
signed in or not (client gallery links still work, see CLAUDE.md).

## Before launch

Tracked in Linear: TYN-368 (Stripe), TYN-369 (email records), TYN-370 (database backup, not blocking), TYN-371 (final checks and lifting Coming Soon), TYN-372 (words, photos, a bookable service).

1. **Real words and photos are in.** Pages with nothing on them hide themselves and drop out of
   the menu and the sitemap, so the site can open with few pages. Any text still starting
   `[Placeholder]` is hidden on the public pages, but check each page once as a visitor.
   The database has no Services yet, so `/book` offers no package (it shows an empty state that
   points to the inquiry form). An admin sets each service's Booking Deposit; a service with no
   deposit is not offered for booking.
2. **Email records at Cloudflare.** Add a `_dmarc` TXT record (`v=DMARC1; p=none;`) and keep only
   the `resend._domainkey` key that Resend shows as the right one (Resend > Domains). Without
   them the inquiry emails are more likely to land in spam.
3. **One real inquiry.** Send one from the live coming soon page. Check that it reaches
   Tynnell's inbox, that the sender gets the reply, and that replying works.
4. **A look on a real phone**, including "Download All" on a large client gallery.
5. **Tynnell has signed in once** and saved something in the studio.
6. **Payments are locked down at Stripe** (the code side is done and tested: the deposit is
   checked against the saved service price, only an admin can change that price, the webhook
   checks Stripe's signature, and card details never touch the site). What is left is in the
   Stripe and Vercel dashboards:
   - Stripe > Developers > API keys: replace the full secret key with a **restricted key** that
     can only write Checkout Sessions and read PaymentIntents and Charges (the booking page
     creates and checks sessions, and the studio revenue and recent orders views read payments;
     the site uses nothing else), then put it in Vercel as `STRIPE_SECRET_KEY`. Open the studio
     revenue page afterwards to confirm it still loads.
   - Stripe > Developers > Webhooks: one endpoint for
     `https://www.tynnellhollinsphotography.com/api/webhooks/stripe` that listens to
     `checkout.session.completed` and `checkout.session.async_payment_succeeded` and nothing else.
     Roll its signing secret once (Linear TYN-368) and set the new one as `STRIPE_WEBHOOK_SECRET`.
   - Vercel: mark `STRIPE_SECRET_KEY` and `STRIPE_WEBHOOK_SECRET` as **Sensitive** so they cannot
     be read back from the dashboard.
   - Stripe: two-step sign-in is on for every login on the account, and Radar (fraud screening)
     is on, which is the default.
   - One real deposit with a real card, then refund it in Stripe. Booking is closed to the public
     until launch ("Booking is not open yet."), so make it while signed in to the studio. Confirm
     Tynnell gets the booking email and the payer gets the receipt, and that the thank-you page
     says "Deposit Received."
   - The reasoning behind each rule is in `docs/security.md`.

## Launch

1. Vercel > the project > Settings > Environment Variables: delete `COMING_SOON` from
   Production (or set it to `false`).
2. Redeploy Production (Deployments > the latest > Redeploy). A changed variable only applies to
   a new deployment.
3. Check as a signed-out visitor, in a private window:
   - `/` shows the home page, `/coming-soon` goes to `/`.
   - `/sitemap.xml` lists the pages that should be public and nothing private.
   - `/robots.txt` allows the site and blocks `/admin`, `/builder`, `/api/` and `/gallery-editor`.
   - The menu, footer and every link on the home page open a real page.
   - `/contact`: send one inquiry and confirm it arrives.
   - `/book`: with `COMING_SOON` off the booking checkout opens to everyone. Start one as a
     visitor, confirm it reaches Stripe's page with the right amount, then close it without paying.
4. Open the address in a message to yourself and check the link preview picture and wording.
   Messaging apps remember a preview for a while, so check it before sharing widely.
5. Search Console: add the site and submit `https://www.tynnellhollinsphotography.com/sitemap.xml`.

## Back out

Set `COMING_SOON=true` again and redeploy. Nothing in the database changes either way.

## First day

Watch the Vercel runtime logs for errors and for `[security]` lines (failed sign-ins, refused
requests). The daily reminder emails (time off ending, gallery expiry) keep running as before.

## Later, not blocking

- The domain is registered at eNom and expires 2027-05-04. Transfer it to Cloudflare Registrar
  before turning off eNom auto-renew, or the domain lapses (Linear TYN-166).
- A lasting database backup. There is no automatic one; a single copy was taken on 2026-12-10.
