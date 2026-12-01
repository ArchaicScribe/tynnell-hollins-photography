import { describe, it, expect } from 'vitest'
import { readFileSync } from 'fs'
import { spawnSync } from 'child_process'
import path from 'path'

// migrate-db.mjs runs raw SQL against the database as the Vercel pre-build
// step, so a SQL typo fails every deploy, and nothing else in the suite
// executes it. These checks read the script as text.
const source = readFileSync(path.resolve(__dirname, 'migrate-db.mjs'), 'utf8')

describe('scripts/migrate-db.mjs', () => {
  // Postgres anonymous blocks are quoted with a pair of dollar signs. A
  // single one is a syntax error ("syntax error at or near $"), which is
  // exactly what a JavaScript String.replace does to "$$" in a replacement
  // string when a block is pasted in by script.
  it('opens and closes every DO block with $$', () => {
    const blocks = source.match(/\bDO \$+ BEGIN/g) ?? []
    const ends = source.match(/\bEND \$+/g) ?? []
    expect(blocks.length).toBeGreaterThan(0)
    expect(blocks.filter(b => b !== 'DO $$ BEGIN')).toEqual([])
    expect(ends.filter(e => e !== 'END $$')).toEqual([])
    expect(ends.length).toBe(blocks.length)
  })

  // This runs on every build. It used to switch "must change password" back on for one
  // account each time, undoing the change the person had already made.
  it('never switches the forced password change back on', () => {
    expect(source).not.toMatch(/UPDATE "users" SET "must_change_password"/)
  })

  // TYN-352: the navbar colours are deliberately empty until chosen (empty
  // means "follow the button colours"), so unlike the other palette columns
  // they get no default and no backfill. A backfill would overwrite the
  // olive the navbar shows today.
  describe('site_design navbar colors (TYN-352)', () => {
    for (const column of ['color_nav_bg', 'color_nav_text']) {
      it(`adds ${column} as a plain varchar with no default`, () => {
        expect(source).toMatch(
          new RegExp(`ALTER TABLE "site_design" ADD COLUMN IF NOT EXISTS "${column}" varchar\\s*\`\\)`),
        )
      })

      it(`does not backfill ${column}`, () => {
        expect(source).not.toMatch(new RegExp(`UPDATE "site_design" SET "${column}"`))
        expect(source).not.toMatch(new RegExp(`\\['${column}'`))
      })
    }
  })

  // TYN-311: galleries.event_date is a Payload `date` field, which Payload
  // stores as timestamp(3) with time zone. Anything else here and the schema
  // push in `next dev` would try to alter the column.
  describe('galleries event date (TYN-311)', () => {
    it('adds event_date as a nullable timestamp with time zone', () => {
      expect(source).toMatch(
        /ALTER TABLE "galleries" ADD COLUMN IF NOT EXISTS "event_date" timestamp\(3\) with time zone\s*`\)/,
      )
    })
  })

  // TYN-13 follow-up: photos.original_filename is a Payload `text` field, so
  // varchar, nullable, matching what the schema push would create.
  describe('site_config footer text', () => {
    for (const column of ['footer_bio', 'footer_location']) {
      it(`adds ${column} as a nullable varchar`, () => {
        expect(source).toMatch(
          new RegExp(`ALTER TABLE "site_config" ADD COLUMN IF NOT EXISTS "${column}" varchar\\s*\`\\)`),
        )
      })
    }
  })

  describe('photos finish signature', () => {
    it('adds finish_signature as a nullable varchar (a Payload text field)', () => {
      expect(source).toMatch(/ALTER TABLE "photos" ADD COLUMN IF NOT EXISTS "finish_signature" varchar\s*`\)/)
    })
  })

  describe('photos original filename (TYN-13)', () => {
    it('adds original_filename as a nullable varchar', () => {
      expect(source).toMatch(/ALTER TABLE "photos" ADD COLUMN IF NOT EXISTS "original_filename" varchar\s*`\)/)
    })
  })

  // `next dev` syncs the database to the Payload config. Anything this
  // script creates under a different name, or with a different rule, than
  // Payload would generate is dropped or duplicated the next time dev runs.
  describe('favorite_lists matches what Payload generates (TYN-13)', () => {
    it('names the one-list-per-client unique index as Payload does', () => {
      expect(source).toMatch(/CREATE UNIQUE INDEX IF NOT EXISTS "gallery_clientEmail_idx"\s+ON "favorite_lists" USING btree \("gallery_id", "client_email"\)/)
    })

    it('names the gallery foreign key as Payload does, with the same delete rule', () => {
      expect(source).toMatch(/ADD CONSTRAINT "favorite_lists_gallery_id_galleries_id_fk"\s+FOREIGN KEY \("gallery_id"\)\s+REFERENCES "galleries"\("id"\)\s+ON DELETE SET NULL/)
    })

    it('removes the differently named index and key an earlier build created', () => {
      expect(source).toContain('DROP INDEX IF EXISTS "favorite_lists_gallery_client_email_idx"')
      expect(source).toContain('ALTER TABLE "favorite_lists" DROP CONSTRAINT IF EXISTS "favorite_lists_gallery_id_fk"')
    })
  })
  // Payload 3.90 added two columns to existing tables: users.reset_password_requested_at
  // (auth) and photos._objectkey (the storage plugin's unique object key). Payload selects
  // every column of a collection, so a database without them fails every users and photos
  // query. The photos name is NOT _object_key: Payload names a field that starts with an
  // underscore by prefixing "_" to to-snake-case(name), and to-snake-case does not split
  // camelCase once the name contains a separator, so _objectKey becomes _objectkey.
  describe('Payload 3.90 columns', () => {
    it('adds users.reset_password_requested_at as a nullable timestamp with time zone', () => {
      expect(source).toMatch(
        /ALTER TABLE "users" ADD COLUMN IF NOT EXISTS "reset_password_requested_at" timestamp\(3\) with time zone\s*`\)/,
      )
    })

    it('adds photos._objectkey as a nullable varchar', () => {
      expect(source).toMatch(/ALTER TABLE "photos" ADD COLUMN IF NOT EXISTS "_objectkey" varchar\s*`\)/)
    })
  })
})

// Preview deployments share the live database, so pushing a branch must not change it.
describe('which builds run the migrations', () => {
  // An address nothing listens on: a run that tries to migrate fails there at once. It
  // always replaces any real address in the environment.
  const NOWHERE = 'postgres://nobody:nothing@127.0.0.1:1/none'
  const build = (env: Record<string, string>) =>
    spawnSync(process.execPath, [path.resolve(__dirname, 'migrate-db.mjs')], {
      env: { ...process.env, VERCEL_ENV: '', MIGRATE_PREVIEW_DATABASE: '', ...env, DATABASE_URI: NOWHERE },
      encoding: 'utf8',
      timeout: 20_000,
    })

  it('leaves the database alone on a preview deployment', { timeout: 30_000 }, () => {
    const result = build({ VERCEL_ENV: 'preview' })

    expect(result.status).toBe(0)
    expect(result.stdout).toContain('Skipping database migrations')
    expect(result.stderr).not.toContain('Migration failed')
  })

  it.each([
    ['for the live site', { VERCEL_ENV: 'production' }],
    ['when run by hand', {}],
    ['on a preview that has its own database', { VERCEL_ENV: 'preview', MIGRATE_PREVIEW_DATABASE: 'true' }],
  ] as [string, Record<string, string>][])('still migrates %s', { timeout: 30_000 }, (_when, env) => {
    const result = build(env)

    expect(result.stderr).toContain('Migration failed')
    expect(result.status).toBe(1)
  })
})
