# Launch checklist

How to take the site from the coming soon page to public. Written 2026-12-11. Until launch,
`COMING_SOON=true` in the Vercel Production environment shows the landing page to everyone,
signed in or not (client gallery links still work, see CLAUDE.md).

## Before launch

1. **Real words and photos are in.** Pages with nothing on them hide themselves and drop out of
   the menu and the sitemap, so the site can open with few pages. Any text still starting
   `[Placeholder]` is hidden on the public pages, but check each page once as a visitor.
2. **Email records at Cloudflare.** Add a `_dmarc` TXT record (`v=DMARC1; p=none;`) and keep only
   the `resend._domainkey` key that Resend shows as the right one (Resend > Domains). Without
   them the inquiry emails are more likely to land in spam.
3. **One real inquiry.** Send one from the live coming soon page. Check that it reaches
   Tynnell's inbox, that the sender gets the reply, and that replying works.
4. **A look on a real phone**, including "Download All" on a large client gallery.
5. **Tynnell has signed in once** and saved something in the studio.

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
