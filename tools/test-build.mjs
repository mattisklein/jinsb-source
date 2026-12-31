import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test from 'node:test'

const black = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAAAAAA6fptVAAAACklEQVR4nGNgAAAAAgABSK+kcQAAAABJRU5ErkJggg==', 'base64')
const white = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAAAAAA6fptVAAAACklEQVR4nGP4DwABAQEAsTj2FAAAAABJRU5ErkJggg==', 'base64')

function fixture(t) {
  const root = mkdtempSync(join(tmpdir(), 'jinsb-build-'))
  t.after(() => rmSync(root, { force: true, recursive: true }))
  const write = (file, value) => writeFileSync(join(root, file), typeof value === 'string' || Buffer.isBuffer(value) ? value : JSON.stringify(value))
  const read = file => readFileSync(join(root, file), 'utf8')
  const build = (...args) => {
    const r = spawnSync(process.execPath, ['tools/build.mjs', ...args], { cwd: root, encoding: 'utf8' })
    if (r.status !== 0) throw new Error(r.stderr || 'Build failed')
    return JSON.parse(read('repo.json'))
  }
  mkdirSync(join(root, 'tools'))
  copyFileSync(new URL('./build.mjs', import.meta.url), join(root, 'tools/build.mjs'))
  write('repo.json', { name: 'Test', description: 'Öffentliche Quelle', packages: [] })
  write('icon.png', black)
  for (const name of ['AppInfo', 'OrbitDock']) {
    mkdirSync(join(root, 'tweaks', name), { recursive: true })
    write(`tweaks/${name}/package.json`, { id: 'io.github.mattisklein.' + name.toLowerCase(), name, version: '0.1.0' })
    write(`tweaks/${name}/tweak.js`, 'throw new Error("never execute")\n')
    write(`tweaks/${name}/icon.png`, white)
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

test('list relative PNGs, embed package icons, and keep old assets intact', t => {
  const { build, write, read, root } = fixture(t)
  const first = build('AppInfo')
  const [entry] = first.packages
  assert.match(first.icon, /^icons\/source-[a-f0-9]{16}\.png$/)
  assert.equal(entry.icon, 'icons/io.github.mattisklein.appinfo-0.1.0.png')
  assert.deepEqual(readFileSync(join(root, first.icon)), black)
  assert.deepEqual(readFileSync(join(root, entry.icon)), white)
  assert.equal(JSON.parse(read(entry.file)).iconData, white.toString('base64'))
  assert(!read('repo.json').includes('iconData'))
  write('icon.png', white)
  assert.throws(() => build('--check'), /source icon/)
  const second = build('AppInfo')
  assert.notEqual(first.icon, second.icon)
  assert.deepEqual(readFileSync(join(root, first.icon)), black)
  write('tweaks/AppInfo/icon.png', black)
  assert.throws(() => build('AppInfo'), /Bump version/)
  write(entry.icon, black)
  assert.throws(() => build('OrbitDock'), /Icon mismatch/)
})

test('missing or malformed icons block publication', t => {
  const { build, write, root } = fixture(t)
  rmSync(join(root, 'icon.png'))
  assert.throws(() => build('AppInfo'), /icon\.png/)
  write('icon.png', black)
  write('tweaks/OrbitDock/icon.png', 'invalid image')
  assert.throws(() => build('AppInfo', 'OrbitDock'), /PNG icon/)
  assert(!existsSync(join(root, 'icons')))
})

test('new tweak folders may use any distinct ID inside the repository namespace', t => {
  const { build, write, root } = fixture(t)
  mkdirSync(join(root, 'tweaks/Third'))
  write('tweaks/Third/tweak.js', 'void 0')
  write('tweaks/Third/icon.png', black)
  const p = { name: 'Third', version: '1.0.0', id: 'outside.namespace' }
  write('tweaks/Third/package.json', p)
  assert.throws(() => build('Third'), /invalid or duplicate package ID/)
  write('tweaks/Third/package.json', { ...p, id: 'io.github.mattisklein.appinfo' })
  assert.throws(() => build('AppInfo', 'Third'), /duplicate package ID/)
  write('tweaks/Third/package.json', { ...p, id: 'io.github.mattisklein.demo-third' })
  assert.equal(build('Third', 'AppInfo').packages.length, 2)
  build('--check')
})
