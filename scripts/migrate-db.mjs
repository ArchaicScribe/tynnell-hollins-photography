/**
 * migrate-db.mjs
 *
 * Lightweight migration runner used as a Vercel pre-build step.
 * Runs pending schema changes directly via pg so we don't need the Payload
 * CLI (which fails on Node v24 due to tsx ESM + extensionless-import issues).
 *
 * Usage:  node scripts/migrate-db.mjs
 * Env:    DATABASE_URI  (standard Neon/postgres connection string)
 *         MIGRATE_PREVIEW_DATABASE  ("true" to also migrate on preview deployments)
 */

import { createRequire } from 'module'

const require = createRequire(import.meta.url)
const { Pool } = require('pg')

// Preview deployments use the same database as the live site, so a branch's schema changes
// would land on it just by being pushed. They skip this step. Once Preview has a database
// of its own, set MIGRATE_PREVIEW_DATABASE=true for the Preview environment only.
if (process.env.VERCEL_ENV === 'preview' && process.env.MIGRATE_PREVIEW_DATABASE !== 'true') {
  console.log('Skipping database migrations on a preview deployment (MIGRATE_PREVIEW_DATABASE is not "true").')
  process.exit(0)
}

const connectionString = process.env.DATABASE_URI
if (!connectionString) {
  console.error('ERROR: DATABASE_URI is not set.')
  process.exit(1)
}

const pool = new Pool({ connectionString, ssl: { rejectUnauthorized: true } })

async function run() {
  const client = await pool.connect()
  try {
    // ------------------------------------------------------------------
    // Migration 20260518_100000: add galleries_photos array table
    // Required by TYN-139: Gallery.photos changed from hasMany relationship
    // to array type, which Payload postgres adapter stores in a dedicated
    // junction table.
    // ------------------------------------------------------------------

    await client.query(`
      CREATE TABLE IF NOT EXISTS "galleries_photos" (
        "id"         serial  PRIMARY KEY NOT NULL,
        "_order"     integer NOT NULL,
        "_parent_id" integer NOT NULL,
        "photo_id"   integer
      )
    `)

    // FK: _parent_id → galleries.id (cascade delete)
    await client.query(`
      DO $$ BEGIN
        ALTER TABLE "galleries_photos"
          ADD CONSTRAINT "galleries_photos_parent_id_fk"
          FOREIGN KEY ("_parent_id")
          REFERENCES "galleries"("id")
          ON DELETE CASCADE ON UPDATE NO ACTION;
      EXCEPTION WHEN duplicate_object THEN NULL;
      END $$
    `)

    // FK: photo_id → photos.id (set null on delete)
    await client.query(`
      DO $$ BEGIN
        ALTER TABLE "galleries_photos"
          ADD CONSTRAINT "galleries_photos_photo_id_fk"
          FOREIGN KEY ("photo_id")
          REFERENCES "photos"("id")
          ON DELETE SET NULL ON UPDATE NO ACTION;
      EXCEPTION WHEN duplicate_object THEN NULL;
      END $$
    `)

    await client.query(`
      CREATE INDEX IF NOT EXISTS "galleries_photos_order_idx"
        ON "galleries_photos" USING btree ("_order")
    `)
    await client.query(`
      CREATE INDEX IF NOT EXISTS "galleries_photos_parent_id_idx"
        ON "galleries_photos" USING btree ("_parent_id")
    `)
    await client.query(`
      CREATE INDEX IF NOT EXISTS "galleries_photos_photo_idx"
        ON "galleries_photos" USING btree ("photo_id")
    `)

    console.log('✓ galleries_photos table ready')

    // ------------------------------------------------------------------
    // Migration 20260605_120000: add booking_settings global table
    // Required by TYN-92: Booking Settings global for configurable
    // lead time and booking window.
    // ------------------------------------------------------------------

    await client.query(`
      CREATE TABLE IF NOT EXISTS "booking_settings" (
        "id"                   serial  PRIMARY KEY NOT NULL,
        "min_lead_time_hours"  numeric DEFAULT 48,
        "max_booking_months"   numeric DEFAULT 24,
        "updated_at"           timestamp(3) with time zone DEFAULT now() NOT NULL,
        "created_at"           timestamp(3) with time zone DEFAULT now() NOT NULL
      )
    `)

    console.log('✓ booking_settings table ready')

    // ------------------------------------------------------------------
    // Migration 20260605_120001: add availability global tables
    // Required by TYN-102: OOO / blocked availability date ranges global.
    // ------------------------------------------------------------------

    await client.query(`
      CREATE TABLE IF NOT EXISTS "availability" (
        "id"          serial  PRIMARY KEY NOT NULL,
        "updated_at"  timestamp(3) with time zone DEFAULT now() NOT NULL,
        "created_at"  timestamp(3) with time zone DEFAULT now() NOT NULL
      )
    `)

    await client.query(`
      CREATE TABLE IF NOT EXISTS "availability_blocked_ranges" (
        "id"                   serial  PRIMARY KEY NOT NULL,
        "_order"               integer NOT NULL,
        "_parent_id"           integer NOT NULL,
        "internal_label"       varchar,
        "start_date"           timestamp(3) with time zone,
        "end_date"             timestamp(3) with time zone,
        "apply_return_buffer"  boolean DEFAULT true,
        "return_buffer_days"   numeric DEFAULT 2,
        "customer_message"     varchar
      )
    `)

    await client.query(`
      DO $$ BEGIN
        ALTER TABLE "availability_blocked_ranges"
          ADD CONSTRAINT "availability_blocked_ranges_parent_id_fk"
          FOREIGN KEY ("_parent_id")
          REFERENCES "availability"("id")
          ON DELETE CASCADE ON UPDATE NO ACTION;
      EXCEPTION WHEN duplicate_object THEN NULL;
      END $$
    `)

    await client.query(`
      CREATE INDEX IF NOT EXISTS "availability_blocked_ranges_order_idx"
        ON "availability_blocked_ranges" USING btree ("_order")
    `)
    await client.query(`
      CREATE INDEX IF NOT EXISTS "availability_blocked_ranges_parent_id_idx"
        ON "availability_blocked_ranges" USING btree ("_parent_id")
    `)

    // ------------------------------------------------------------------
    // Migration 20260605_200000: add notification_sent column to
    // availability_blocked_ranges for TYN-110 return notification cron.
    // ------------------------------------------------------------------

    await client.query(`
      ALTER TABLE "availability_blocked_ranges"
        ADD COLUMN IF NOT EXISTS "notification_sent" boolean DEFAULT false
    `)

    console.log('✓ availability tables ready')

    // ------------------------------------------------------------------
    // Migration 20260608_100000: add galleries_rels table
    // Required by reverting TYN-139: Gallery.photos changed back from
    // array type to hasMany relationship so the admin shows a multi-select
    // search picker instead of one-at-a-time row additions.
    // Payload postgres adapter stores hasMany relationships in a _rels table.
    // ------------------------------------------------------------------

    await client.query(`
      CREATE TABLE IF NOT EXISTS "galleries_rels" (
        "id"        serial  PRIMARY KEY NOT NULL,
        "order"     integer,
        "parent_id" integer NOT NULL,
        "path"      varchar NOT NULL,
        "photos_id" integer
      )
    `)

    await client.query(`
      DO $$ BEGIN
        ALTER TABLE "galleries_rels"
          ADD CONSTRAINT "galleries_rels_parent_id_fk"
          FOREIGN KEY ("parent_id")
          REFERENCES "galleries"("id")
          ON DELETE CASCADE ON UPDATE NO ACTION;
      EXCEPTION WHEN duplicate_object THEN NULL;
      END $$
    `)

    await client.query(`
      DO $$ BEGIN
        ALTER TABLE "galleries_rels"
          ADD CONSTRAINT "galleries_rels_photos_id_fk"
          FOREIGN KEY ("photos_id")
          REFERENCES "photos"("id")
          ON DELETE SET NULL ON UPDATE NO ACTION;
      EXCEPTION WHEN duplicate_object THEN NULL;
      END $$
    `)

    await client.query(`
      CREATE INDEX IF NOT EXISTS "galleries_rels_order_idx"
        ON "galleries_rels" USING btree ("order")
    `)
    await client.query(`
      CREATE INDEX IF NOT EXISTS "galleries_rels_parent_id_idx"
        ON "galleries_rels" USING btree ("parent_id")
    `)
    await client.query(`
      CREATE INDEX IF NOT EXISTS "galleries_rels_photos_id_idx"
        ON "galleries_rels" USING btree ("photos_id")
    `)

    console.log('✓ galleries_rels table ready')

    // ------------------------------------------------------------------
    // Migration 20260608_200000: seed galleries_photos from galleries_rels
    // Required by TYN-193: Gallery.photos switched back to array type so
    // Payload's built-in drag handles work for reordering. galleries_photos
    // already has the right schema (_order, _parent_id, photo_id) from
    // TYN-139. This migration copies any rows from galleries_rels that
    // haven't already been copied so existing gallery data is preserved.
    // ------------------------------------------------------------------

    await client.query(`
      INSERT INTO "galleries_photos" ("_order", "_parent_id", "photo_id")
      SELECT
        (ROW_NUMBER() OVER (
          PARTITION BY parent_id
          ORDER BY COALESCE("order", 99999) ASC
        ) - 1) AS "_order",
        parent_id AS "_parent_id",
        photos_id AS "photo_id"
      FROM "galleries_rels"
      WHERE path = 'photos'
        AND photos_id IS NOT NULL
        AND NOT EXISTS (
          SELECT 1 FROM "galleries_photos" gp
          WHERE gp."_parent_id" = "galleries_rels".parent_id
        )
    `)

    console.log('✓ galleries_photos seeded from galleries_rels')

    // ------------------------------------------------------------------
    // Migration 20260609_100000: add featured column to testimonials
    // Required by TYN-191: featured checkbox for homepage curation.
    // Only testimonials with featured=true appear on the homepage;
    // all testimonials still appear on /testimonials.
    // ------------------------------------------------------------------

    await client.query(`
      ALTER TABLE "testimonials"
        ADD COLUMN IF NOT EXISTS "featured" boolean DEFAULT false
    `)

    console.log('✓ testimonials.featured column ready')

    // ------------------------------------------------------------------
    // Migration 20260611_100000: add builder global table
    // Required by TYN-214: Puck visual-builder POC stores the whole page
    // document as a single JSON blob in the `builder` global.
    // ------------------------------------------------------------------

    // The `builder` global was a single-page POC store; it was replaced by the
    // `pages` collection (TYN-216). Drop the orphaned table so dev schema-push
    // does not prompt and prod stays clean. (POC data is disposable.)
    await client.query(`DROP TABLE IF EXISTS "builder"`)

    console.log('✓ builder table dropped (replaced by pages collection)')

    // ------------------------------------------------------------------
    // Migration 20260611_110000: add pages collection table
    // Required by TYN-216: multi-page visual builder. Each row is one page
    // composed in /builder; `content` is the Puck document JSON.
    // ------------------------------------------------------------------

    await client.query(`
      CREATE TABLE IF NOT EXISTS "pages" (
        "id"          serial  PRIMARY KEY NOT NULL,
        "title"       varchar,
        "slug"        varchar,
        "content"     jsonb,
        "published"   boolean DEFAULT false,
        "updated_at"  timestamp(3) with time zone DEFAULT now() NOT NULL,
        "created_at"  timestamp(3) with time zone DEFAULT now() NOT NULL
      )
    `)

    await client.query(`
      CREATE UNIQUE INDEX IF NOT EXISTS "pages_slug_idx" ON "pages" USING btree ("slug")
    `)

    console.log('✓ pages table ready')

    // ------------------------------------------------------------------
    // Migration 20260612_100000: add display_order to pages (TYN-225)
    // Builder page-list manual reordering. Backfill existing rows with their
    // id so every page has a stable distinct order.
    // ------------------------------------------------------------------

    await client.query(`
      ALTER TABLE "pages" ADD COLUMN IF NOT EXISTS "display_order" numeric
    `)
    await client.query(`
      UPDATE "pages" SET "display_order" = "id" WHERE "display_order" IS NULL
    `)

    console.log('✓ pages.display_order ready')

    // ------------------------------------------------------------------
    // Migration 20260612_120000: page placement flags (TYN-226 / TYN-227)
    // `show_in_nav` lets a builder page appear in the public site menu.
    // `is_homepage` lets a builder page render at "/" as the site homepage.
    // Both default false so existing pages are untouched (URL-only, as before).
    // ------------------------------------------------------------------

    await client.query(`
      ALTER TABLE "pages" ADD COLUMN IF NOT EXISTS "show_in_nav" boolean DEFAULT false
    `)
    await client.query(`
      ALTER TABLE "pages" ADD COLUMN IF NOT EXISTS "is_homepage" boolean DEFAULT false
    `)

    console.log('✓ pages placement flags ready')

    // ------------------------------------------------------------------
    // Migration 20260613_100000: gallery taped-photo display style (TYN-235)
    // Boolean flag: when true the public /portfolio/[slug] page renders the
    // gallery with the editorial taped-photo treatment instead of a clean grid.
    // Default false so existing galleries are unchanged.
    // ------------------------------------------------------------------

    await client.query(`
      ALTER TABLE "galleries" ADD COLUMN IF NOT EXISTS "taped_style" boolean DEFAULT false
    `)

    console.log('✓ galleries.taped_style ready')

    // ------------------------------------------------------------------
    // Migration 20260616_100000: must_change_password column on users (TYN-175)
    // When true the admin UI prompts the user to set a new password before
    // they can continue. Set when a person is invited, never here: this script
    // runs on every build.
    // ------------------------------------------------------------------

    await client.query(`
      ALTER TABLE "users" ADD COLUMN IF NOT EXISTS "must_change_password" boolean DEFAULT false
    `)

    console.log('✓ users.must_change_password ready')

    // ------------------------------------------------------------------
    // Migration 20260619_100000: galleries hero_photo_id column (TYN-239)
    // Separate hero photo for the full-bleed gallery page banner, distinct
    // from the cover photo used on the portfolio index card.
    // Optional: when null the page falls back to coverPhoto.
    // ------------------------------------------------------------------

    await client.query(`
      ALTER TABLE "galleries"
        ADD COLUMN IF NOT EXISTS "hero_photo_id" integer
          REFERENCES "photos" ("id")
          ON DELETE SET NULL
    `)

    console.log('✓ galleries.hero_photo_id ready')

    // ------------------------------------------------------------------
    // Migration 20260619_200000: galleries.status column (gallery editor)
    // Draft/published toggle for the Pixieset-style gallery editor.
    // Default 'published' so all existing galleries remain visible.
    // ------------------------------------------------------------------

    await client.query(`
      ALTER TABLE "galleries"
        ADD COLUMN IF NOT EXISTS "status" varchar(20) DEFAULT 'published'
    `)

    console.log('✓ galleries.status ready')

    // ------------------------------------------------------------------
    // Migration 20260629_100000: gallery password protection (TYN-10)
    // is_password_protected: toggle requiring a password to view the gallery
    // password: plaintext password visitors must enter
    // Default false/null so all existing galleries remain publicly accessible.
    // ------------------------------------------------------------------

    await client.query(`
      ALTER TABLE "galleries"
        ADD COLUMN IF NOT EXISTS "is_password_protected" boolean DEFAULT false
    `)
    await client.query(`
      ALTER TABLE "galleries"
        ADD COLUMN IF NOT EXISTS "password" varchar
    `)

    console.log('✓ galleries password protection columns ready')

    // ------------------------------------------------------------------
    // Migration 20260629_200000: testimonials.photo_id column
    // Optional relationship to a Photo in the library. When set, the public
    // /testimonials page displays the photo full-width with the testimonial.
    // ------------------------------------------------------------------

    await client.query(`
      ALTER TABLE "testimonials"
        ADD COLUMN IF NOT EXISTS "photo_id" integer
          REFERENCES "photos" ("id")
          ON DELETE SET NULL
    `)

    console.log('✓ testimonials.photo_id ready')

    // ------------------------------------------------------------------
    // Migration 20260629_300000: posts.category column
    // Optional select field so posts can be filtered by category on the
    // public blog page (Style Guide, Portrait Sessions, Weddings, etc.)
    // ------------------------------------------------------------------

    await client.query(`
      ALTER TABLE "posts"
        ADD COLUMN IF NOT EXISTS "category" varchar(40)
    `)

    console.log('✓ posts.category ready')

    // ------------------------------------------------------------------
    // Migration 20260630_100000: galleries.allow_download column
    // Per-gallery toggle letting Tynnell decide whether clients can
    // download photos. Default false so existing galleries are unchanged.
    // ------------------------------------------------------------------

    await client.query(`
      ALTER TABLE "galleries"
        ADD COLUMN IF NOT EXISTS "allow_download" boolean DEFAULT false
    `)

    console.log('✓ galleries.allow_download ready')

    // ------------------------------------------------------------------
    // Migration 20260701_100000: projects collection (TYN-124/125/126/127)
    // Client Project Management - central record for each client engagement
    // (replaces Pixieset Studio Manager). Sessions, payments, and documents
    // are array sub-tables keyed to the parent project.
    // ------------------------------------------------------------------

    await client.query(`
      CREATE TABLE IF NOT EXISTS "projects" (
        "id"              serial  PRIMARY KEY NOT NULL,
        "title"           varchar NOT NULL,
        "status"          varchar DEFAULT 'inquiry' NOT NULL,
        "client_name"     varchar NOT NULL,
        "client_email"    varchar NOT NULL,
        "project_type"    varchar,
        "project_date"    timestamp(3) with time zone,
        "location"        varchar,
        "description"     varchar,
        "internal_notes"  varchar,
        "updated_at"      timestamp(3) with time zone DEFAULT now() NOT NULL,
        "created_at"      timestamp(3) with time zone DEFAULT now() NOT NULL
      )
    `)

    await client.query(`
      CREATE TABLE IF NOT EXISTS "projects_sessions" (
        "id"            serial  PRIMARY KEY NOT NULL,
        "_order"        integer NOT NULL,
        "_parent_id"    integer NOT NULL,
        "session_date"  timestamp(3) with time zone NOT NULL,
        "location"      varchar,
        "session_type"  varchar,
        "duration"      numeric,
        "notes"         varchar
      )
    `)
    await client.query(`
      DO $$ BEGIN
        ALTER TABLE "projects_sessions"
          ADD CONSTRAINT "projects_sessions_parent_id_fk"
          FOREIGN KEY ("_parent_id")
          REFERENCES "projects"("id")
          ON DELETE CASCADE ON UPDATE NO ACTION;
      EXCEPTION WHEN duplicate_object THEN NULL;
      END $$
    `)
    await client.query(`
      CREATE INDEX IF NOT EXISTS "projects_sessions_order_idx" ON "projects_sessions" USING btree ("_order")
    `)
    await client.query(`
      CREATE INDEX IF NOT EXISTS "projects_sessions_parent_id_idx" ON "projects_sessions" USING btree ("_parent_id")
    `)

    await client.query(`
      CREATE TABLE IF NOT EXISTS "projects_payments" (
        "id"          serial  PRIMARY KEY NOT NULL,
        "_order"      integer NOT NULL,
        "_parent_id"  integer NOT NULL,
        "label"       varchar NOT NULL,
        "amount"      numeric NOT NULL,
        "due_date"    timestamp(3) with time zone,
        "status"      varchar DEFAULT 'upcoming' NOT NULL,
        "notes"       varchar
      )
    `)
    await client.query(`
      DO $$ BEGIN
        ALTER TABLE "projects_payments"
          ADD CONSTRAINT "projects_payments_parent_id_fk"
          FOREIGN KEY ("_parent_id")
          REFERENCES "projects"("id")
          ON DELETE CASCADE ON UPDATE NO ACTION;
      EXCEPTION WHEN duplicate_object THEN NULL;
      END $$
    `)
    await client.query(`
      CREATE INDEX IF NOT EXISTS "projects_payments_order_idx" ON "projects_payments" USING btree ("_order")
    `)
    await client.query(`
      CREATE INDEX IF NOT EXISTS "projects_payments_parent_id_idx" ON "projects_payments" USING btree ("_parent_id")
    `)

    await client.query(`
      CREATE TABLE IF NOT EXISTS "projects_documents" (
        "id"             serial  PRIMARY KEY NOT NULL,
        "_order"         integer NOT NULL,
        "_parent_id"     integer NOT NULL,
        "title"          varchar NOT NULL,
        "document_type"  varchar DEFAULT 'contract' NOT NULL,
        "status"         varchar DEFAULT 'draft' NOT NULL,
        "document_date"  timestamp(3) with time zone,
        "amount"         numeric,
        "external_link"  varchar,
        "notes"          varchar
      )
    `)
    await client.query(`
      DO $$ BEGIN
        ALTER TABLE "projects_documents"
          ADD CONSTRAINT "projects_documents_parent_id_fk"
          FOREIGN KEY ("_parent_id")
          REFERENCES "projects"("id")
          ON DELETE CASCADE ON UPDATE NO ACTION;
      EXCEPTION WHEN duplicate_object THEN NULL;
      END $$
    `)
    await client.query(`
      CREATE INDEX IF NOT EXISTS "projects_documents_order_idx" ON "projects_documents" USING btree ("_order")
    `)
    await client.query(`
      CREATE INDEX IF NOT EXISTS "projects_documents_parent_id_idx" ON "projects_documents" USING btree ("_parent_id")
    `)

    console.log('✓ projects tables ready')

    // ------------------------------------------------------------------
    // Migration 20260708_100000: users.role column (TYN-302)
    // Admin: full access. Content Editor: Photos/Galleries/Posts/
    // Testimonials/Services/Pages only, not Users/Site Config/Booking
    // Settings/Availability. Existing rows default to 'admin' since both
    // current accounts (Tynnell + developer) are fully trusted.
    // ------------------------------------------------------------------

    await client.query(`
      ALTER TABLE "users" ADD COLUMN IF NOT EXISTS "role" varchar(20) DEFAULT 'admin'
    `)
    await client.query(`
      UPDATE "users" SET "role" = 'admin' WHERE "role" IS NULL
    `)

    console.log('✓ users.role ready')

    // ------------------------------------------------------------------
    // Migration 20260715_100000: site_design global table (TYN-314)
    // Site-wide theme (logo, fonts, colors, spacing, button style,
    // animations) edited from the /design Studio page. Defaults match
    // tokens.css's existing hardcoded values so publishing for the first
    // time is a no-op visually until something is actually changed.
    // ------------------------------------------------------------------

    await client.query(`
      CREATE TABLE IF NOT EXISTS "site_design" (
        "id"                  serial  PRIMARY KEY NOT NULL,
        "logo_url"            varchar,
        "heading_font"        varchar DEFAULT 'poppins',
        "body_font"           varchar DEFAULT 'poppins',
        "color_bg"            varchar DEFAULT '#0C0C0C',
        "color_bg_accent"     varchar DEFAULT '#131313',
        "color_heading"       varchar DEFAULT '#D6D1CE',
        "color_body"          varchar DEFAULT '#E6E1DE',
        "color_detail"        varchar DEFAULT '#9B9A9A',
        "color_btn_bg"        varchar DEFAULT '#9B9A9A',
        "spacing_scale"       varchar DEFAULT 'normal',
        "button_style"        varchar DEFAULT 'sharp',
        "animations_enabled"  boolean DEFAULT true,
        "updated_at"          timestamp(3) with time zone DEFAULT now() NOT NULL,
        "created_at"          timestamp(3) with time zone DEFAULT now() NOT NULL
      )
    `)

    console.log('✓ site_design table ready')

    // ------------------------------------------------------------------
    // Migration 20260717_100000: site_design.favicon_url column (TYN-321)
    // Optional custom favicon shown in the browser tab, set from the
    // /design editor's Logo & Branding section. Falls back to the
    // app/favicon.ico file convention when null.
    // ------------------------------------------------------------------

    await client.query(`
      ALTER TABLE "site_design" ADD COLUMN IF NOT EXISTS "favicon_url" varchar
    `)

    console.log('✓ site_design.favicon_url column ready')

    // ------------------------------------------------------------------
    // Migration 20260717_200000: site_design watermark columns (TYN-322)
    // watermark_enabled/watermark_url control whether newly-uploaded photos
    // get a watermark composited onto their thumbnail/card/hero preview
    // sizes at ingest time. The full original (used by gallery downloads)
    // is never watermarked. Existing photos are unaffected - new uploads
    // only, per TYN-322's scope.
    // ------------------------------------------------------------------

    await client.query(`
      ALTER TABLE "site_design" ADD COLUMN IF NOT EXISTS "watermark_enabled" boolean DEFAULT false
    `)
    await client.query(`
      ALTER TABLE "site_design" ADD COLUMN IF NOT EXISTS "watermark_url" varchar
    `)

    console.log('✓ site_design watermark columns ready')

    // ------------------------------------------------------------------
    // Migration 20260719_100000: site_design tape/polaroid frame colors
    // (TYN-338). Previously a hardcoded sitewide CSS constant
    // (--tape-mat/--tape-color in tokens.css) - defaults here match those
    // same values so publishing for the first time is a no-op visually.
    // ------------------------------------------------------------------

    await client.query(`
      ALTER TABLE "site_design" ADD COLUMN IF NOT EXISTS "tape_mat_color" varchar DEFAULT '#f4efe8'
    `)
    await client.query(`
      ALTER TABLE "site_design" ADD COLUMN IF NOT EXISTS "tape_color" varchar DEFAULT 'rgba(214, 209, 206, 0.42)'
    `)

    console.log('✓ site_design tape/polaroid frame color columns ready')

    // ------------------------------------------------------------------
    // Migration 20260717_300000: gallery_presets global table (TYN-323)
    // Defaults applied automatically when a new gallery is created (see the
    // applyGalleryPresets hook in collections/Galleries.ts), edited from the
    // Settings > Gallery Presets section. default_status defaults to 'draft'
    // to match the create-modal behavior that existed before this feature.
    // ------------------------------------------------------------------

    await client.query(`
      CREATE TABLE IF NOT EXISTS "gallery_presets" (
        "id"                     serial  PRIMARY KEY NOT NULL,
        "default_category"       varchar,
        "default_status"         varchar DEFAULT 'draft',
        "default_taped_style"    boolean DEFAULT false,
        "default_featured"       boolean DEFAULT false,
        "default_allow_download" boolean DEFAULT false,
        "updated_at"             timestamp(3) with time zone DEFAULT now() NOT NULL,
        "created_at"             timestamp(3) with time zone DEFAULT now() NOT NULL
      )
    `)

    console.log('✓ gallery_presets table ready')

    // ------------------------------------------------------------------
    // Migration 20260717_400000: galleries client-sharing/expiry columns
    // (TYN-324). client_name/client_email/expires_at are set via the new
    // "Send Gallery Email" flow (app/api/galleries/[id]/share); expiry_
    // reminder_sent is an idempotency flag reset to false whenever
    // client_email or expires_at changes (see the resetExpiryReminderOnChange
    // beforeChange hook in collections/Galleries.ts), and flipped to true by
    // the gallery-expiry-notify cron once a reminder has gone out.
    // ------------------------------------------------------------------

    await client.query(`
      ALTER TABLE "galleries" ADD COLUMN IF NOT EXISTS "client_name" varchar
    `)
    await client.query(`
      ALTER TABLE "galleries" ADD COLUMN IF NOT EXISTS "client_email" varchar
    `)
    await client.query(`
      ALTER TABLE "galleries" ADD COLUMN IF NOT EXISTS "expires_at" timestamp(3) with time zone
    `)
    await client.query(`
      ALTER TABLE "galleries" ADD COLUMN IF NOT EXISTS "expiry_reminder_sent" boolean DEFAULT false
    `)

    console.log('✓ galleries client-sharing/expiry columns ready')

    // ------------------------------------------------------------------
    // Migration 20260717_500000: email_templates global table (TYN-324)
    // Editable copy for the Collection Sharing and Expiry Reminder client
    // emails, edited from Settings > Email Templates. {{token}} placeholders
    // in *_heading/*_body are interpolated at send time
    // (app/lib/templateInterpolation.ts) - see app/api/galleries/[id]/share
    // and app/api/cron/gallery-expiry-notify.
    // ------------------------------------------------------------------

    await client.query(`
      CREATE TABLE IF NOT EXISTS "email_templates" (
        "id"                     serial  PRIMARY KEY NOT NULL,
        "share_subject"          varchar,
        "share_heading"          varchar,
        "share_body"             varchar,
        "share_button_label"     varchar,
        "reminder_subject"       varchar,
        "reminder_heading"       varchar,
        "reminder_body"          varchar,
        "reminder_button_label"  varchar,
        "reminder_days_before"   numeric DEFAULT 3,
        "updated_at"             timestamp(3) with time zone DEFAULT now() NOT NULL,
        "created_at"             timestamp(3) with time zone DEFAULT now() NOT NULL
      )
    `)

    console.log('✓ email_templates table ready')

    // ------------------------------------------------------------------
    // Migration 20260720_100000: galleries.seo_indexable + site_design
    // sharpening_level columns (TYN-325)
    // seo_indexable controls whether a gallery is excluded from search-engine
    // indexing (robots noindex), independent of `status`. sharpening_level
    // is a sitewide default applied to newly-uploaded photos' web display
    // sizes only (see app/lib/photoFinish.ts) - the full original is untouched.
    // ------------------------------------------------------------------

    await client.query(`
      ALTER TABLE "galleries" ADD COLUMN IF NOT EXISTS "seo_indexable" boolean DEFAULT true
    `)
    console.log('✓ galleries.seo_indexable column ready')

    await client.query(`
      ALTER TABLE "site_design" ADD COLUMN IF NOT EXISTS "sharpening_level" varchar DEFAULT 'none'
    `)
    console.log('✓ site_design.sharpening_level column ready')

    // Performance mode (2026-11-19): turns the photo filter and paper grain off.
    await client.query(`
      ALTER TABLE "site_design" ADD COLUMN IF NOT EXISTS "performance_mode" boolean DEFAULT false
    `)
    console.log('✓ site_design.performance_mode column ready')

    // Soft section edges (2026-11-24): a plain boolean column, on by default.
    await client.query(`
      ALTER TABLE "site_design" ADD COLUMN IF NOT EXISTS "soft_band_edges" boolean DEFAULT true
    `)
    console.log('✓ site_design.soft_band_edges column ready')

    // ------------------------------------------------------------------
    // Migration 20260721_100000: drop NOT NULL on galleries.cover_photo_id
    // (TYN-312). A brand-new gallery has no photos yet, so requiring a cover
    // at creation time made "New Collection" fail every time - every read
    // site already renders a "No cover" placeholder for a missing cover, so
    // this was a schema oversight, not a UI gap.
    // ------------------------------------------------------------------

    await client.query(`
      ALTER TABLE "galleries" ALTER COLUMN "cover_photo_id" DROP NOT NULL
    `)
    console.log('✓ galleries.cover_photo_id now nullable')

    // ------------------------------------------------------------------
    // Migration 20260721_200000: pages.promoted_route column
    // Lets a builder page replace a real, hand-coded route (e.g. /about)
    // instead of rendering at its own slug - same idea as is_homepage's
    // promotion of "/", generalized so each new promotable route doesn't
    // need its own boolean column. See collections/Pages.ts.
    // ------------------------------------------------------------------

    await client.query(`
      ALTER TABLE "pages" ADD COLUMN IF NOT EXISTS "promoted_route" varchar
    `)
    console.log('✓ pages.promoted_route column ready')

    // ------------------------------------------------------------------
    // Migration 20260722_180000: services/testimonials promotable routes
    // Payload's Postgres adapter backs this select field with a real
    // Postgres enum type (enum_pages_promoted_route), not the plain varchar
    // the migration above adds - the column had already been created as an
    // enum by Payload's own schema management before this ran. New select
    // options need the enum type itself extended, or saving a page with
    // promotedRoute: 'services' fails with "invalid input value for enum".
    // ADD VALUE IF NOT EXISTS runs outside a transaction block here (no
    // surrounding BEGIN in this script), which Postgres requires.
    // ------------------------------------------------------------------

    await client.query(`ALTER TYPE "enum_pages_promoted_route" ADD VALUE IF NOT EXISTS 'services'`)
    await client.query(`ALTER TYPE "enum_pages_promoted_route" ADD VALUE IF NOT EXISTS 'testimonials'`)
    console.log('✓ enum_pages_promoted_route has services/testimonials')

    // ------------------------------------------------------------------
    // Migration 20260722_190000: contact promotable route (phase 5)
    // Same enum-extend requirement as services/testimonials above.
    // ------------------------------------------------------------------

    await client.query(`ALTER TYPE "enum_pages_promoted_route" ADD VALUE IF NOT EXISTS 'contact'`)
    console.log('✓ enum_pages_promoted_route has contact')

    // ------------------------------------------------------------------
    // Migration 20260722_200000: blog promotable route (phase 6)
    // Same enum-extend requirement as the routes above.
    // ------------------------------------------------------------------

    await client.query(`ALTER TYPE "enum_pages_promoted_route" ADD VALUE IF NOT EXISTS 'blog'`)
    console.log('✓ enum_pages_promoted_route has blog')

    // ------------------------------------------------------------------
    // Migration 20260723_100000: about_page_values.photo_id column (TYN-345)
    // Lets each About page "value"/specialty item carry an optional photo,
    // shown when a visitor clicks or hovers that item. FK set null on
    // delete so removing a photo from the library doesn't break the row.
    // ------------------------------------------------------------------

    await client.query(`
      ALTER TABLE "about_page_values" ADD COLUMN IF NOT EXISTS "photo_id" integer
    `)
    await client.query(`
      DO $$ BEGIN
        ALTER TABLE "about_page_values"
          ADD CONSTRAINT "about_page_values_photo_id_fk"
          FOREIGN KEY ("photo_id")
          REFERENCES "photos"("id")
          ON DELETE SET NULL;
      EXCEPTION
        WHEN duplicate_object THEN NULL;
      END $$;
    `)
    await client.query(`
      CREATE INDEX IF NOT EXISTS "about_page_values_photo_idx"
        ON "about_page_values" USING btree ("photo_id")
    `)
    console.log('✓ about_page_values.photo_id column ready')

    // ------------------------------------------------------------------
    // Migration 20260806_100000: full palette coverage on site_design
    // Only 6 of the site's color tokens were adjustable from /design. The
    // card, hover, overlay, button-text, button-hover and border tokens were
    // hardcoded dark in app/(site)/styles/tokens.css, which made a light/dark
    // inversion impossible without a code change. Plain varchar columns (the
    // existing color columns are varchar too), backfilled with the previous
    // hardcoded values so this is a no-op until someone edits them.
    // ------------------------------------------------------------------

    const SITE_DESIGN_COLORS = [
      ['color_bg_card', '#1a1a1a'],
      ['color_bg_hover', '#222222'],
      ['color_bg_overlay', 'rgba(12, 12, 12, 0.76)'],
      ['color_btn_text', '#E6E1DE'],
      ['color_btn_hover', '#807F7F'],
      ['color_border', 'rgba(214, 209, 206, 0.08)'],
      ['color_border_subtle', 'rgba(214, 209, 206, 0.06)'],
      ['color_border_solid', '#1e1e1e'],
    ]

    for (const [column, fallback] of SITE_DESIGN_COLORS) {
      await client.query(
        `ALTER TABLE "site_design" ADD COLUMN IF NOT EXISTS "${column}" varchar`
      )
      await client.query(
        `UPDATE "site_design" SET "${column}" = $1 WHERE "${column}" IS NULL`,
        [fallback]
      )
    }
    console.log('✓ site_design palette columns ready')

    // ------------------------------------------------------------------
    // Migration 20261111_100000: navbar colours on site_design (TYN-352)
    // The solid navbar used the button colours. These two let it have its own.
    // No default and no backfill on purpose: NULL means "follow the button
    // colours", so the live navbar does not change until someone picks one.
    // ------------------------------------------------------------------

    await client.query(`
      ALTER TABLE "site_design" ADD COLUMN IF NOT EXISTS "color_nav_bg" varchar
    `)
    await client.query(`
      ALTER TABLE "site_design" ADD COLUMN IF NOT EXISTS "color_nav_text" varchar
    `)
    console.log('✓ site_design navbar color columns ready')

    // ------------------------------------------------------------------
    // Migration 20261112_100000: galleries.event_date (TYN-311)
    // Optional date of the session or event, set on the Create New
    // Collection page. A Payload `date` field is timestamp(3) with time
    // zone, so it is created as exactly that to match the schema push.
    // ------------------------------------------------------------------

    await client.query(`
      ALTER TABLE "galleries" ADD COLUMN IF NOT EXISTS "event_date" timestamp(3) with time zone
    `)
    console.log('✓ galleries.event_date column ready')

    // ------------------------------------------------------------------
    // Migration 20261112_110000: photos.original_filename (TYN-13 follow-up)
    // The name of the file as uploaded, before Payload's de-dup suffix. A
    // Payload `text` field is varchar, so it is created as exactly that.
    // Photos uploaded earlier stay NULL; readers fall back to filename.
    // ------------------------------------------------------------------

    await client.query(`
      ALTER TABLE "photos" ADD COLUMN IF NOT EXISTS "original_filename" varchar
    `)
    console.log('✓ photos.original_filename column ready')

    // photos.finish_signature: what a photo's web sizes were finished with, so "Apply
    // to all photos" can skip the ones already at the current look. A Payload text
    // field is varchar. Photos finished before it existed stay NULL (unknown), and are
    // rebuilt once by the next Apply, which then marks them.
    await client.query(`
      ALTER TABLE "photos" ADD COLUMN IF NOT EXISTS "finish_signature" varchar
    `)
    console.log('✓ photos.finish_signature column ready')

    // ------------------------------------------------------------------
    // Migration 20260806_110000: Rising Roots type system (four font roles)
    // heading_font and body_font are REAL Postgres enums, so new faces need
    // ALTER TYPE ... ADD VALUE rather than a plain column change - same trap
    // as enum_pages_promoted_route above. The two new roles (accent, script)
    // get their own enum types.
    // ------------------------------------------------------------------

    for (const face of ['cormorant', 'barlow', 'jost']) {
      await client.query(
        `ALTER TYPE "enum_site_design_heading_font" ADD VALUE IF NOT EXISTS '${face}'`
      )
      await client.query(
        `ALTER TYPE "enum_site_design_body_font" ADD VALUE IF NOT EXISTS '${face}'`
      )
    }
    console.log('✓ site_design font enums extended')

    await client.query(`
      DO $$ BEGIN
        CREATE TYPE "enum_site_design_accent_font" AS ENUM
          ('poppins', 'tangerine', 'abril', 'cormorant', 'barlow', 'jost');
      EXCEPTION WHEN duplicate_object THEN NULL;
      END $$
    `)
    await client.query(`
      DO $$ BEGIN
        CREATE TYPE "enum_site_design_script_font" AS ENUM ('parisienne', 'tangerine');
      EXCEPTION WHEN duplicate_object THEN NULL;
      END $$
    `)
    await client.query(`
      ALTER TABLE "site_design"
        ADD COLUMN IF NOT EXISTS "accent_font" "enum_site_design_accent_font"
        DEFAULT 'cormorant'
    `)
    await client.query(`
      ALTER TABLE "site_design"
        ADD COLUMN IF NOT EXISTS "script_font" "enum_site_design_script_font"
        DEFAULT 'parisienne'
    `)
    await client.query(
      `UPDATE "site_design" SET "accent_font" = 'cormorant' WHERE "accent_font" IS NULL`
    )
    await client.query(
      `UPDATE "site_design" SET "script_font" = 'parisienne' WHERE "script_font" IS NULL`
    )
    console.log('✓ site_design accent/script font columns ready')

    // Birthstone, the closest free script to the reference's Nostalgia (2026-11-24).
    // The script font is a Payload select, so it is a real Postgres enum: a new
    // choice needs ADD VALUE or saving it in /design fails. Runs outside a transaction.
    await client.query(`ALTER TYPE "enum_site_design_script_font" ADD VALUE IF NOT EXISTS 'birthstone'`)
    console.log('✓ enum_site_design_script_font has birthstone')

    // ------------------------------------------------------------------
    // Migration 20260810_120000: shell finishes (paper grain + photo
    // treatment). Both are Payload selects, which the postgres adapter backs
    // with real enum types, so they need CREATE TYPE rather than plain
    // varchar columns. Defaults are the "off" values, so this is inert until
    // someone changes them in /design.
    // ------------------------------------------------------------------

    await client.query(`
      DO $$ BEGIN
        CREATE TYPE "enum_site_design_paper_grain" AS ENUM
          ('none', 'subtle', 'medium', 'strong');
      EXCEPTION WHEN duplicate_object THEN NULL;
      END $$
    `)
    await client.query(`
      DO $$ BEGIN
        CREATE TYPE "enum_site_design_photo_treatment" AS ENUM
          ('color', 'muted', 'faded', 'bw');
      EXCEPTION WHEN duplicate_object THEN NULL;
      END $$
    `)
    await client.query(`
      ALTER TABLE "site_design"
        ADD COLUMN IF NOT EXISTS "paper_grain" "enum_site_design_paper_grain"
        DEFAULT 'none'
    `)
    await client.query(`
      ALTER TABLE "site_design"
        ADD COLUMN IF NOT EXISTS "photo_treatment" "enum_site_design_photo_treatment"
        DEFAULT 'color'
    `)
    await client.query(
      `UPDATE "site_design" SET "paper_grain" = 'none' WHERE "paper_grain" IS NULL`
    )
    await client.query(
      `UPDATE "site_design" SET "photo_treatment" = 'color' WHERE "photo_treatment" IS NULL`
    )
    console.log('✓ site_design paper_grain/photo_treatment columns ready')

    // ------------------------------------------------------------------
    // Migration 20260810_130000: tape frame shadow (TYN-338 follow-on)
    // The last hardcoded piece of the taped photo treatment. A select, so
    // the postgres adapter wants a real enum type.
    // ------------------------------------------------------------------

    await client.query(`
      DO $$ BEGIN
        CREATE TYPE "enum_site_design_tape_shadow" AS ENUM
          ('none', 'soft', 'medium', 'strong');
      EXCEPTION WHEN duplicate_object THEN NULL;
      END $$
    `)
    await client.query(`
      ALTER TABLE "site_design"
        ADD COLUMN IF NOT EXISTS "tape_shadow" "enum_site_design_tape_shadow"
        DEFAULT 'soft'
    `)
    await client.query(
      `UPDATE "site_design" SET "tape_shadow" = 'soft' WHERE "tape_shadow" IS NULL`
    )
    console.log('✓ site_design tape_shadow column ready')

    // ------------------------------------------------------------------
    // Migration 20261104_100000: pages.draft_content column
    // "Save draft" in the page builder used to write `content`, the column
    // the public site renders, so saving a draft (or previewing) published
    // it. Drafts now live here until Publish copies them into `content`.
    // Nullable with no default: existing pages have no pending draft.
    // ------------------------------------------------------------------

    await client.query(`
      ALTER TABLE "pages" ADD COLUMN IF NOT EXISTS "draft_content" jsonb
    `)
    console.log('✓ pages.draft_content column ready')

    // ------------------------------------------------------------------
    // Migration 20261204_100000: posts.draft_edits column
    // Autosave in the blog editor wrote straight to published posts, so
    // half-finished edits appeared on the site. Edits to a published post now
    // wait here until Update copies them onto the post.
    // ------------------------------------------------------------------

    await client.query(`
      ALTER TABLE "posts" ADD COLUMN IF NOT EXISTS "draft_edits" jsonb
    `)
    console.log('✓ posts.draft_edits column ready')

    // ------------------------------------------------------------------
    // Migration 20261105_100000: site_config_menu_cards (Rising Roots gap 4)
    // The "Work with me" cards in the full-screen menu, an array field on
    // the SiteConfig global (maxRows 2). The shape Payload's postgres adapter
    // builds for an array field: varchar id (Payload generates the value),
    // _order, _parent_id with a cascade FK to the parent. Do NOT "align" this
    // to the serial ids some older array tables here use; varchar is what
    // Payload expects. Additive only; existing data is untouched.
    // ------------------------------------------------------------------

    await client.query(`
      CREATE TABLE IF NOT EXISTS "site_config_menu_cards" (
        "_order"      integer NOT NULL,
        "_parent_id"  integer NOT NULL,
        "id"          varchar PRIMARY KEY NOT NULL,
        "title"       varchar,
        "link_label"  varchar,
        "href"        varchar,
        "image_url"   varchar
      )
    `)
    await client.query(`
      DO $$ BEGIN
        ALTER TABLE "site_config_menu_cards"
          ADD CONSTRAINT "site_config_menu_cards_parent_id_fk"
          FOREIGN KEY ("_parent_id")
          REFERENCES "site_config"("id")
          ON DELETE CASCADE ON UPDATE NO ACTION;
      EXCEPTION WHEN duplicate_object THEN NULL;
      END $$
    `)
    await client.query(`
      CREATE INDEX IF NOT EXISTS "site_config_menu_cards_order_idx"
        ON "site_config_menu_cards" USING btree ("_order")
    `)
    await client.query(`
      CREATE INDEX IF NOT EXISTS "site_config_menu_cards_parent_id_idx"
        ON "site_config_menu_cards" USING btree ("_parent_id")
    `)
    console.log('✓ site_config_menu_cards table ready')

    // ------------------------------------------------------------------
    // Migration 20261105_200000: site_config freebie columns (Rising Roots
    // gap 5). The title and link of the free guide /api/subscribe emails to
    // a Freebie signup. Plain nullable text; empty until the guide exists.
    // ------------------------------------------------------------------

    await client.query(`
      ALTER TABLE "site_config" ADD COLUMN IF NOT EXISTS "freebie_title" varchar
    `)
    await client.query(`
      ALTER TABLE "site_config" ADD COLUMN IF NOT EXISTS "freebie_url" varchar
    `)
    console.log('✓ site_config freebie columns ready')

    // ------------------------------------------------------------------
    // Migration 20261116_100000: site_config footer text (Rising Roots
    // footer). The bio and location line shown in the footer. Plain
    // nullable text; the bio stays empty until Tynnell writes one.
    // ------------------------------------------------------------------

    await client.query(`
      ALTER TABLE "site_config" ADD COLUMN IF NOT EXISTS "footer_bio" varchar
    `)
    await client.query(`
      ALTER TABLE "site_config" ADD COLUMN IF NOT EXISTS "footer_location" varchar
    `)
    console.log('✓ site_config footer columns ready')

    // ------------------------------------------------------------------
    // Migration 20261110_100000: client favorites (TYN-13).
    // Two gallery settings (the per-gallery switch and an optional cap), and
    // the favorite_lists table: one row per client per gallery, holding the
    // photo ids they hearted and what was last sent to Tynnell.
    //
    // Every name and rule below is the one Payload's own schema generates
    // for collections/FavoriteLists.ts, because `next dev` syncs the database
    // to that schema: anything named differently here would be dropped or
    // duplicated the next time dev runs (scripts/migrate-db.test.ts checks
    // the two that matter).
    //
    // That includes the gallery foreign key's ON DELETE SET NULL, which on a
    // NOT NULL column means "refuse". A gallery's lists are deleted by the
    // beforeDelete hook in collections/Galleries.ts instead.
    //
    // The unique index is what makes "one list per email per gallery" hold
    // when two tabs start a list at the same moment (see
    // app/api/favorites/start/route.ts).
    // ------------------------------------------------------------------

    await client.query(`
      ALTER TABLE "galleries" ADD COLUMN IF NOT EXISTS "favorites_enabled" boolean DEFAULT false
    `)
    await client.query(`
      ALTER TABLE "galleries" ADD COLUMN IF NOT EXISTS "favorites_limit" numeric
    `)

    await client.query(`
      CREATE TABLE IF NOT EXISTS "favorite_lists" (
        "id"             serial  PRIMARY KEY NOT NULL,
        "gallery_id"     integer NOT NULL,
        "client_name"    varchar,
        "client_email"   varchar NOT NULL,
        "photo_ids"      jsonb,
        "sent_at"        timestamp(3) with time zone,
        "sent_photo_ids" jsonb,
        "updated_at"     timestamp(3) with time zone DEFAULT now() NOT NULL,
        "created_at"     timestamp(3) with time zone DEFAULT now() NOT NULL
      )
    `)
    // The first build of this migration created the key and the unique index
    // under other names; remove those so each exists once.
    await client.query(`
      ALTER TABLE "favorite_lists" DROP CONSTRAINT IF EXISTS "favorite_lists_gallery_id_fk"
    `)
    await client.query(`
      DROP INDEX IF EXISTS "favorite_lists_gallery_client_email_idx"
    `)
    await client.query(`
      DO $$ BEGIN
        ALTER TABLE "favorite_lists"
          ADD CONSTRAINT "favorite_lists_gallery_id_galleries_id_fk"
          FOREIGN KEY ("gallery_id")
          REFERENCES "galleries"("id")
          ON DELETE SET NULL ON UPDATE NO ACTION;
      EXCEPTION WHEN duplicate_object THEN NULL;
      END $$
    `)
    await client.query(`
      CREATE INDEX IF NOT EXISTS "favorite_lists_gallery_idx" ON "favorite_lists" USING btree ("gallery_id")
    `)
    await client.query(`
      CREATE INDEX IF NOT EXISTS "favorite_lists_client_email_idx" ON "favorite_lists" USING btree ("client_email")
    `)
    await client.query(`
      CREATE UNIQUE INDEX IF NOT EXISTS "gallery_clientEmail_idx"
        ON "favorite_lists" USING btree ("gallery_id", "client_email")
    `)
    await client.query(`
      CREATE INDEX IF NOT EXISTS "favorite_lists_updated_at_idx" ON "favorite_lists" USING btree ("updated_at")
    `)
    await client.query(`
      CREATE INDEX IF NOT EXISTS "favorite_lists_created_at_idx" ON "favorite_lists" USING btree ("created_at")
    `)

    // Payload checks its document-lock table on every update and delete, and
    // that table has one column per collection.
    await client.query(`
      ALTER TABLE IF EXISTS "payload_locked_documents_rels"
        ADD COLUMN IF NOT EXISTS "favorite_lists_id" integer
    `)
    await client.query(`
      DO $$ BEGIN
        ALTER TABLE "payload_locked_documents_rels"
          ADD CONSTRAINT "payload_locked_documents_rels_favorite_lists_fk"
          FOREIGN KEY ("favorite_lists_id")
          REFERENCES "favorite_lists"("id")
          ON DELETE CASCADE ON UPDATE NO ACTION;
      EXCEPTION
        WHEN duplicate_object THEN NULL;
        WHEN undefined_table THEN NULL;
      END $$
    `)
    await client.query(`
      DO $$ BEGIN
        CREATE INDEX IF NOT EXISTS "payload_locked_documents_rels_favorite_lists_id_idx"
          ON "payload_locked_documents_rels" USING btree ("favorite_lists_id");
      EXCEPTION WHEN undefined_table THEN NULL;
      END $$
    `)
    console.log('✓ client favorites (galleries columns + favorite_lists) ready')

    // ------------------------------------------------------------------
    // Migration 20261110_120000: photos.original_key (TYN-11). Where each
    // photo's full-resolution original sits in the private
    // R2_ORIGINALS_BUCKET. Null for photos uploaded before it existed, until
    // the backfill route moves them.
    // ------------------------------------------------------------------

    await client.query(`
      ALTER TABLE "photos" ADD COLUMN IF NOT EXISTS "original_key" varchar
    `)
    console.log('✓ photos.original_key column ready')

    // ------------------------------------------------------------------
    // Migration 20261214_100000: download limit per gallery (TYN-11).
    // The limit on the gallery, and one row per photo downloaded from it.
    // gallery_downloads is not a Payload collection: it is only read and
    // written by app/lib/galleryDownloads.ts.
    // ------------------------------------------------------------------
    await client.query(`
      ALTER TABLE "galleries" ADD COLUMN IF NOT EXISTS "download_limit" numeric
    `)
    await client.query(`
      CREATE TABLE IF NOT EXISTS "gallery_downloads" (
        "gallery_id" integer NOT NULL REFERENCES "galleries"("id") ON DELETE CASCADE,
        "photo_id"   integer NOT NULL,
        "created_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
        PRIMARY KEY ("gallery_id", "photo_id")
      )
    `)
    console.log('✓ gallery download limit ready')

    // ------------------------------------------------------------------
    // Migration 20261214_160000: the 'leaf' button shape (TYN-359).
    // ------------------------------------------------------------------
    await client.query(`ALTER TYPE "enum_site_design_button_style" ADD VALUE IF NOT EXISTS 'leaf'`)
    console.log('✓ leaf button shape ready')

    // Payload 3.90 added a column to each of two existing tables, and Payload
    // selects every column of a collection, so a database without them fails
    // every users and photos query. Both are nullable and need no backfill.
    // The photos name is "_objectkey", not "_object_key": for a field that
    // starts with an underscore Payload prefixes "_" to to-snake-case(name),
    // and to-snake-case does not split camelCase when a separator is present.
    await client.query(`
      ALTER TABLE "users" ADD COLUMN IF NOT EXISTS "reset_password_requested_at" timestamp(3) with time zone
    `)
    await client.query(`
      ALTER TABLE "photos" ADD COLUMN IF NOT EXISTS "_objectkey" varchar
    `)
    console.log('✓ Payload 3.90 columns (users.reset_password_requested_at, photos._objectkey) ready')

    // ------------------------------------------------------------------
    // Migration 20261207_100000: the studio's copy of each inquiry. Names
    // are the ones Payload's own schema generates.
    // ------------------------------------------------------------------
    await client.query(`
      CREATE TABLE IF NOT EXISTS "inquiries" (
        "id"         serial  PRIMARY KEY NOT NULL,
        "name"       varchar NOT NULL,
        "email"      varchar NOT NULL,
        "phone"      varchar,
        "form"       varchar,
        "details"    varchar,
        "message"    varchar,
        "emailed"    boolean DEFAULT false,
        "updated_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
        "created_at" timestamp(3) with time zone DEFAULT now() NOT NULL
      )
    `)
    await client.query(`
      CREATE INDEX IF NOT EXISTS "inquiries_updated_at_idx" ON "inquiries" USING btree ("updated_at")
    `)
    await client.query(`
      CREATE INDEX IF NOT EXISTS "inquiries_created_at_idx" ON "inquiries" USING btree ("created_at")
    `)
    // Payload's document-lock table has one column per collection.
    await client.query(`
      ALTER TABLE IF EXISTS "payload_locked_documents_rels"
        ADD COLUMN IF NOT EXISTS "inquiries_id" integer
    `)
    await client.query(`
      DO $$ BEGIN
        ALTER TABLE "payload_locked_documents_rels"
          ADD CONSTRAINT "payload_locked_documents_rels_inquiries_fk"
          FOREIGN KEY ("inquiries_id")
          REFERENCES "inquiries"("id")
          ON DELETE CASCADE ON UPDATE NO ACTION;
      EXCEPTION
        WHEN duplicate_object THEN NULL;
        WHEN undefined_table THEN NULL;
      END $$
    `)
    await client.query(`
      DO $$ BEGIN
        CREATE INDEX IF NOT EXISTS "payload_locked_documents_rels_inquiries_id_idx"
          ON "payload_locked_documents_rels" USING btree ("inquiries_id");
      EXCEPTION WHEN undefined_table THEN NULL;
      END $$
    `)
    console.log('✓ inquiries table ready')

    // ------------------------------------------------------------------
    // Migration 20261208_100000: when the emailed temporary password of an
    // invite stops working. Empty for everyone invited before this.
    // ------------------------------------------------------------------
    await client.query(`
      ALTER TABLE "users" ADD COLUMN IF NOT EXISTS "temp_password_expires_at" timestamp(3) with time zone
    `)
    console.log('✓ users.temp_password_expires_at ready')

    // ------------------------------------------------------------------
    // Migration 20261211_100000: the photo chosen for the link preview
    // picture. Empty keeps the photo that ships with the site.
    // ------------------------------------------------------------------
    await client.query(`
      ALTER TABLE "site_config" ADD COLUMN IF NOT EXISTS "share_image_url" varchar
    `)
    console.log('✓ site_config.share_image_url ready')

    // ------------------------------------------------------------------
    // Migration 20261214_180000: the "full" photo size (TYN-361), a copy in
    // the photo's own shape for the full-screen view. The other sizes are
    // cut to a fixed shape. Empty until a photo's sizes are next rebuilt.
    // ------------------------------------------------------------------
    await client.query(`
      ALTER TABLE "photos"
        ADD COLUMN IF NOT EXISTS "sizes_full_url" varchar,
        ADD COLUMN IF NOT EXISTS "sizes_full_width" numeric,
        ADD COLUMN IF NOT EXISTS "sizes_full_height" numeric,
        ADD COLUMN IF NOT EXISTS "sizes_full_mime_type" varchar,
        ADD COLUMN IF NOT EXISTS "sizes_full_filesize" numeric,
        ADD COLUMN IF NOT EXISTS "sizes_full_filename" varchar
    `)
    await client.query(`
      CREATE INDEX IF NOT EXISTS "photos_sizes_full_sizes_full_filename_idx"
        ON "photos" USING btree ("sizes_full_filename")
    `)
    console.log('✓ photos full size columns ready')
  } finally {
    client.release()
    await pool.end()
  }
}

run().catch((err) => {
  console.error('Migration failed:', err)
  process.exit(1)
})
