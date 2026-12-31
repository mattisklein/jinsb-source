import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test from 'node:test'

function fixture(t) {
  const root = mkdtempSync(join(tmpdir(), 'jinsb-build-'))
  t.after(() => rmSync(root, { force: true, recursive: true }))
  const write = (file, value) => writeFileSync(join(root, file), typeof value === 'string' ? value : JSON.stringify(value))
  const read = file => readFileSync(join(root, file), 'utf8')
  const build = (...args) => {
    const r = spawnSync(process.execPath, ['tools/build.mjs', ...args], { cwd: root, encoding: 'utf8' })
    if (r.status !== 0) throw new Error(r.stderr || 'Build failed')
    return JSON.parse(read('repo.json'))
  }
  mkdirSync(join(root, 'tools'))
  copyFileSync(new URL('./build.mjs', import.meta.url), join(root, 'tools/build.mjs'))
  write('repo.json', { name: 'Test', description: 'Öffentliche Quelle', packages: [] })
  for (const name of ['AppInfo', 'OrbitDock']) {
    mkdirSync(join(root, 'tweaks', name), { recursive: true })
    write(`tweaks/${name}/package.json`, { id: 'io.github.mattisklein.' + name.toLowerCase(), name, version: '0.1.0' })
    write(`tweaks/${name}/tweak.js`, 'throw new Error("never execute")\n')
  }
  return { root, read, write, build }
}

test('build separately, preserve releases and check byte-level hashes', t => {
  const { build, read, write } = fixture(t)
  const first = build('AppInfo').packages[0]
  const bytes = read(first.file)
  assert.equal(first.sha256, createHash('sha256').update(bytes).digest('hex'))
  assert.equal(JSON.parse(bytes).script, read('tweaks/AppInfo/tweak.js'))
  const source = build('OrbitDock')
  assert.equal(source.description, 'Öffentliche Quelle')
  assert.equal(source.packages.length, 2)
  assert.deepEqual(source.packages[0], first)
  const index = read('repo.json')
  build('OrbitDock', 'AppInfo')
  build('--check')
  assert.equal(index, read('repo.json'))
  const p = JSON.parse(read('tweaks/AppInfo/package.json'))
  write('tweaks/AppInfo/tweak.js', 'void 0')
  assert.throws(() => build('--check'), /Bump version/)
  assert.throws(() => build('AppInfo'), /Bump version/)
  assert.equal(index, read('repo.json'))
  write('tweaks/AppInfo/package.json', { ...p, version: '0.1.1' })
  const updated = build('AppInfo')
  assert.deepEqual(updated.packages[1], source.packages[1])
  assert.equal(updated.packages[0].version, '0.1.1')
  assert.equal(read(first.file), bytes)
  write('tweaks/AppInfo/package.json', p)
  assert.throws(() => build('AppInfo'), /downgrade/)
})

test('reject invalid scripts and metadata before writing any package', t => {
  const { build, read, write, root } = fixture(t)
  const index = read('repo.json')
  assert.throws(() => build('--check', 'AppInfo'))
  assert.throws(() => build('../bad'))
  write('tweaks/OrbitDock/tweak.js', 'const invalid = ;')
  assert.throws(() => build('AppInfo', 'OrbitDock'))
  write('tweaks/OrbitDock/package.json', { id: 'wrong' })
  assert.throws(() => build('AppInfo', 'OrbitDock'))
  assert.equal(read('repo.json'), index)
  assert(!existsSync(join(root, 'packages')))
})

test('stop on a modified release even when building a different package', t => {
  const { build, write } = fixture(t)
  write(build('AppInfo').packages[0].file, 'changed')
  assert.throws(() => build('OrbitDock'), /Checksum mismatch/)
  assert.throws(() => build('--check'), /Checksum mismatch/)
})
