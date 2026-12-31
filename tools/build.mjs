// node tools/build.mjs AppInfo [OrbitDock]   ·   node tools/build.mjs --check
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { existsSync, mkdirSync, readdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { Script } from 'node:vm'

const root = fileURLToPath(new URL('../', import.meta.url))
const validId = id => typeof id === 'string' && id.length <= 100 && /^io\.github\.mattisklein\.[A-Za-z0-9][A-Za-z0-9._-]*$/.test(id)
const validFolder = name => /^[A-Za-z0-9][A-Za-z0-9._-]*$/.test(name)
const keys = ['id', 'name', 'version', 'author', 'description', 'section', 'only', 'app']
const read = file => readFileSync(join(root, file), 'utf8')
const json = obj => JSON.stringify(obj, null, 2) + '\n'
const hash = data => createHash('sha256').update(data).digest('hex')
const fileFor = p => `packages/${p.id}-${p.version}.json`
const iconFor = p => `icons/${p.id}-${p.version}.png`
const version = /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$/
const compare = (a, b) => a.localeCompare(b, 'en', { numeric: true })

function png(path) {
  const data = readFileSync(join(root, path))
  assert(data.length < 4 * 1024 * 1024, `${path}: icon must be smaller than 4 MiB`)
  assert(data.length >= 57 && data.subarray(0, 16).toString('hex') === '89504e470d0a1a0a0000000d49484452'
    && data.readUInt32BE(16) && data.readUInt32BE(20) && data.includes('IDAT')
    && data.subarray(-12).toString('hex') === '0000000049454e44ae426082', `${path}: expected a PNG icon`)
  return data
}

function pack(folder, p) {
  const dir = `tweaks/${folder}/`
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
  const icon = png(dir + 'icon.png')
  const body = json({ ...metadata, prefs, script, iconData: icon.toString('base64') })
  assert(Buffer.byteLength(body) <= 2 * 1024 * 1024, `${folder}: package exceeds 2 MiB`)
  return { entry: { ...metadata, file: fileFor(p), sha256: hash(body), icon: iconFor(p) }, body, icon }
}

function main(args) {
  const check = args.includes('--check')
  const names = args.filter(a => a !== '--check')
  assert(check || names.length, 'Usage: node tools/build.mjs [--check] AppInfo [OrbitDock]')
  assert(names.every(validFolder) && new Set(names).size === names.length, 'Invalid or duplicate tweak folder')
  const source = JSON.parse(read('repo.json'))
  assert(typeof source.name === 'string' && source.name.trim() && Array.isArray(source.packages), 'Invalid repo.json')
  const entries = new Map()
  for (const e of source.packages) {
    assert(!entries.has(e.id), `Duplicate id ${e.id} in repo.json`)
    assert(validId(e.id) && version.test(e.version) && e.file === fileFor(e), 'Unexpected package entry')
    const release = readFileSync(join(root, e.file))
    assert.equal(hash(release), e.sha256, `Checksum mismatch: ${e.file}`)
    if (e.icon) {
      assert.equal(e.icon, iconFor(e))
      assert(png(e.icon).toString('base64') === JSON.parse(release).iconData, `Icon mismatch: ${e.icon}`)
    }
    entries.set(e.id, e)
  }
  const pending = new Map()
  function stage(path, data) {
    const dest = join(root, path)
    if (existsSync(dest)) assert.equal(hash(readFileSync(dest)), hash(data), `Immutable file: ${path}`)
    else {
      assert(!check, `Missing release file: ${path}`)
      pending.set(dest, data)
    }
  }
  const logo = png('icon.png')
  const logoPath = `icons/source-${hash(logo).slice(0, 16)}.png`
  if (check) assert(source.icon === logoPath && !source.iconData, 'Rebuild source icon')
  source.icon = logoPath
  delete source.iconData
  stage(logoPath, logo)
  const folders = new Set(names)
  if (check && entries.size) {
    for (const d of readdirSync(join(root, 'tweaks'), { withFileTypes: true })) {
      if (d.isDirectory() && validFolder(d.name) && existsSync(join(root, 'tweaks', d.name, 'package.json'))) folders.add(d.name)
    }
  }
  const seen = new Set()
  for (const folder of folders) {
    const p = JSON.parse(read(`tweaks/${folder}/package.json`))
    const previous = entries.get(p.id)
    if (!previous && !names.includes(folder)) continue
    assert(validId(p.id) && !seen.has(p.id), `${folder}: invalid or duplicate package ID`)
    seen.add(p.id)
    const { entry, body, icon } = pack(folder, p)
    if (check || entry.version === previous?.version) {
      assert.deepEqual(entry, previous, `${folder}: release differs from source. Bump version and rebuild.`)
      continue
    }
    if (previous) assert(compare(entry.version, previous.version) > 0, `${folder}: cannot downgrade`)
    stage(entry.file, body)
    stage(entry.icon, icon)
    entries.set(entry.id, entry)
  }
  for (const e of entries.values()) {
    assert(e.icon, `${e.id}: bump version and rebuild with icon.png`)
    if (check) assert(seen.has(e.id), `${e.id}: source missing`)
  }
  source.packages = [...entries.values()].sort((a, b) => compare(a.id, b.id))
  const index = json(source)
  assert(Buffer.byteLength(index) <= 8 * 1024 * 1024, 'Index exceeds 8 MiB')
  if (!check) {
    mkdirSync(join(root, 'packages'), { recursive: true })
    mkdirSync(join(root, 'icons'), { recursive: true })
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
