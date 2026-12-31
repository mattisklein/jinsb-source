// node tools/build.mjs AppInfo [OrbitDock]   ·   node tools/build.mjs --check
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { Script } from 'node:vm'

const root = fileURLToPath(new URL('../', import.meta.url))
const ids = new Map([
  ['AppInfo', 'io.github.mattisklein.appinfo'],
  ['OrbitDock', 'io.github.mattisklein.orbitdock'],
])
const keys = ['id', 'name', 'version', 'author', 'description', 'section', 'only', 'app']
const read = file => readFileSync(join(root, file), 'utf8')
const json = obj => JSON.stringify(obj, null, 2) + '\n'
const hash = data => createHash('sha256').update(data).digest('hex')
const fileFor = p => `packages/${p.id}-${p.version}.json`
const version = /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$/
const compare = (a, b) => a.localeCompare(b, 'en', { numeric: true })

function pack(folder) {
  const dir = `tweaks/${folder}/`
  const p = JSON.parse(read(dir + 'package.json'))
  assert.equal(p.id, ids.get(folder), `${folder}: expected ${ids.get(folder)}`)
  assert(typeof p.name === 'string' && p.name.trim(), `${folder}: missing name`)
  assert(typeof p.version === 'string' && version.test(p.version), `${folder}: use major.minor.patch`)
  assert([undefined, 'duo', 'bar'].includes(p.only), `${folder}: invalid only`)
  if ('app' in p) assert(typeof p.app === 'string' && /^[A-Za-z0-9.-]+$/.test(p.app))
  const { prefs = [] } = p
  assert(Array.isArray(prefs), `${folder}: invalid prefs`)
  const seen = new Set()
  for (const pref of prefs) {
    assert(['note', 'slider', 'switch', 'text', 'choice'].includes(pref.kind), `${folder}: invalid setting`)
    if (pref.kind === 'note') continue
    assert(typeof pref.key === 'string' && pref.key.trim() && !seen.has(pref.key),
      `${folder}: missing or duplicate key ${pref.key}`)
    seen.add(pref.key)
  }
  const script = read(dir + 'tweak.js').replace(/\r\n?/g, '\n')
  assert(script.trim(), `${folder}: empty tweak.js`)
  new Script(script, { filename: dir + 'tweak.js' }) // Parse only.
  const metadata = Object.fromEntries(keys.filter(k => k in p).map(k => [k, p[k]]))
  const body = json({ ...metadata, prefs, script })
  assert(Buffer.byteLength(body) <= 2 * 1024 * 1024, `${folder}: package exceeds 2 MiB`)
  return { entry: { ...metadata, file: fileFor(p), sha256: hash(body) }, body }
}

function main(args) {
  const check = args.includes('--check')
  const names = args.filter(a => a !== '--check')
  assert(check || names.length, 'Usage: node tools/build.mjs [--check] AppInfo [OrbitDock]')
  assert(names.every(n => ids.has(n)) && new Set(names).size === names.length, 'Unknown or duplicate tweak')
  const source = JSON.parse(read('repo.json'))
  assert(typeof source.name === 'string' && source.name.trim() && Array.isArray(source.packages), 'Invalid repo.json')
  const entries = new Map()
  for (const e of source.packages) {
    assert(!entries.has(e.id), `Duplicate id ${e.id} in repo.json`)
    assert([...ids.values()].includes(e.id) && version.test(e.version) && e.file === fileFor(e), 'Unexpected package entry')
    assert.equal(hash(readFileSync(join(root, e.file))), e.sha256, `Checksum mismatch: ${e.file}`)
    entries.set(e.id, e)
  }
  const pending = new Map()
  for (const [folder, id] of ids) {
    const previous = entries.get(id)
    if (!names.includes(folder) && !(check && previous)) continue
    const { entry, body } = pack(folder)
    if (check || entry.version === previous?.version) {
      assert.deepEqual(entry, previous, `${folder}: release differs from source. Bump version and rebuild.`)
      continue
    }
    if (previous) assert(compare(entry.version, previous.version) > 0, `${folder}: cannot downgrade`)
    const dest = join(root, entry.file)
    if (existsSync(dest)) assert.equal(hash(readFileSync(dest)), entry.sha256, `Immutable file: ${entry.file}`)
    else pending.set(dest, body)
    entries.set(id, entry)
  }
  source.packages = [...entries.values()].sort((a, b) => compare(a.id, b.id))
  const index = json(source)
  assert(Buffer.byteLength(index) <= 8 * 1024 * 1024, 'Index exceeds 8 MiB')
  if (!check) {
    mkdirSync(join(root, 'packages'), { recursive: true })
    for (const [path, body] of pending) writeFileSync(path, body, { flag: 'wx' })
    const temp = join(root, `.repo-${process.pid}.tmp`)
    writeFileSync(temp, index, { flag: 'wx' })
    renameSync(temp, join(root, 'repo.json'))
  }
  console.log(`${check ? 'Verified' : 'Built'} ${entries.size} package(s) in repo.json`)
}

try {
  main(process.argv.slice(2))
} catch (error) {
  console.error(error.message)
  process.exitCode = 1
}
