import { describe, it, expect } from 'vitest'
import { spawnSync } from 'child_process'
import path from 'path'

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
