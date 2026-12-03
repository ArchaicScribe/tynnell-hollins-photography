import { describe, it, expect } from 'vitest'
import { execSync } from 'child_process'
import { readFileSync } from 'fs'
import { builtinModules } from 'module'
import pkg from '@/package.json'

// The sign-in gate, the migration script and the upload routes imported packages that were only
// installed because something else happened to need them. An unrelated update could remove
// them, or change their version unnoticed.

const IMPORT = /(?:^|\n)(?:import|export)\s[^'"\n]*?from\s*['"]([^'"]+)['"]|(?:^|\n)import\s*['"]([^'"]+)['"]|(?:^|\n)\}\s*from\s*['"]([^'"]+)['"]|\bimport\(\s*['"]([^'"]+)['"]\s*\)/g

describe('package.json', () => {
  it('lists every package the code imports', () => {
    const declared = new Set([...Object.keys(pkg.dependencies), ...Object.keys(pkg.devDependencies)])
    const missing = new Set<string>()
    for (const file of execSync('git ls-files "*.ts" "*.tsx" "*.mjs"').toString().split('\n').filter(Boolean)) {
      for (const match of readFileSync(file, 'utf8').matchAll(IMPORT)) {
        const spec = match.slice(1).find(Boolean)!
        if (/^(\.|\/|@\/|node:|@payload-config)/.test(spec)) continue
        const name = spec.split('/').slice(0, spec.startsWith('@') ? 2 : 1).join('/')
        if (!declared.has(name) && !builtinModules.includes(name)) missing.add(name)
      }
    }

    expect([...missing].sort()).toEqual([])
  })
})
