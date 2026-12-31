import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { Script } from 'node:vm'

const source = new URL('../tweaks/AppInfo/tweak.js', import.meta.url)
const script = new Script(readFileSync(source, 'utf8'), { filename: source.pathname })

// Model only the UI tree, target/action events and metadata used by App-Infos.
function ui(kind, fields = {}) {
  const children = [], gestures = []
  const obj = new Proxy({
    kind, children, gestures,
    respondsToSelector_: name => name in fields,
    call: (name, ...args) => typeof fields[name] === 'function' ? fields[name](...args) : fields[name],
    isEqual_: other => other === obj,
    initWithFrame_: () => obj, layer: () => obj,
    initWithTarget_action_(target, action) { Object.assign(obj, { target, action }); return obj },
    addTarget_action_forControlEvents_(target, action, events) { Object.assign(obj, { target, action, events }) },
    addSubview_(child) { children.push(child); child.parent = obj },
    subviews: () => children.slice(),
    removeFromSuperview() {
      if (obj.parent) obj.parent.children.splice(obj.parent.children.indexOf(obj), 1)
      obj.parent = null
    },
    gestureRecognizers: () => gestures,
    addGestureRecognizer_(g) { gestures.push(g); g.view = () => obj },
    removeGestureRecognizer_(g) { gestures.splice(gestures.indexOf(g), 1); g.view = () => null },
    state: () => 3,
    tag: () => fields.tag,
    bounds: () => [0, 0, 390, 844],
  }, {
    get(target, key) {
      if (typeof key === 'string' && /^set[A-Z].*_$/u.test(key)) {
        return value => { fields[key[3].toLowerCase() + key.slice(4, -1)] = value }
      }
      return target[key]
    },
  })
  obj.fields = fields
  return obj
}

function setup({ folder = false, metadata = {} } = {}) {
  const win = ui('UIWindow')
  const icon = ui('SBIcon', { isFolder: folder, applicationBundleID: 'de.demo.post', displayName: 'Post' })
  const view = ui('SBIconView', { window: win, icon })
  const hooks = new Map(), copied = []
  const color = { colorWithAlphaComponent_: () => color }
  const classes = {
    LSApplicationProxy: ui('proxy', { 'applicationProxyForIdentifier:': ui('app', metadata) }),
    UIColor: new Proxy({}, { get: () => () => color }),
    UIFont: { systemFontOfSize_weight_: () => ({}) },
    UIImage: { systemImageNamed_: name => name },
    UIPasteboard: { generalPasteboard: () => ({ setString_: text => copied.push(text) }) },
  }
  let toggle, resize
  script.runInNewContext({
    cls: name => classes[name] ?? { alloc: () => ui(name) },
    views: name => name === 'SBIconView' ? [view] : [],
    hook(name, action, fn) { hooks.set(name + '.' + action, fn); return true },
    onSwitch(fn) { toggle = fn },
    pref: key => key !== 'animate',
    log() {}, onPrefs() {}, whenGone() {}, every() {},
    after(seconds, fn) {
      if (seconds === 0.01) fn()
      if (seconds === 0.65) resize = fn
    },
  })
  const walk = elem => [elem, ...elem.children.flatMap(walk)]
  const fire = elem => hooks.get(elem.target.kind + '.' + elem.action)(elem.target, () => {})
  return {
    win, view, toggle, copied,
    rotate() { win.bounds = () => [0, 0, 844, 390]; resize() },
    swipe: () => fire(view.gestures[0]),
    labels: () => walk(win).filter(v => v.kind === 'UILabel').map(v => v.fields.text),
    tap: label => fire(walk(win).find(v => v.events === 64 && v.fields.accessibilityLabel === label)),
  }
}

test('upward swipe displays details and only an explicit tap copies the bundle ID', () => {
  const app = setup({ metadata: { shortVersionString: '3.2', bundleVersion: '119', staticDiskUsage: 2400000 } })
  assert.equal(app.view.gestures.length, 1)
  assert.equal(app.view.gestures[0].fields.direction, 4)
  app.swipe()
  for (const text of ['Post', 'de.demo.post', '3.2', '119', '2,4 MB']) assert(app.labels().includes(text), text)
  assert.deepEqual(app.copied, [])
  app.tap('Bundle-ID kopieren')
  assert.deepEqual(app.copied, ['de.demo.post'])
  app.tap('Schließen')
  assert.equal(app.win.children.length, 0)
})

test('missing optional data is omitted and toggling restores a single gesture', () => {
  const app = setup()
  app.swipe()
  assert(app.labels().includes('de.demo.post'))
  for (const text of ['Version', 'Build', 'Cache', 'App-Größe', 'Installiert']) assert(!app.labels().includes(text))
  app.toggle(false)
  assert.equal(app.win.children.length, 0)
  assert.equal(app.view.gestures.length, 0)
  app.toggle(true)
  assert.equal(app.view.gestures.length, 1)
  app.swipe()
  assert.equal(app.win.children.length, 1)
})

test('folders have no app information card', () => {
  const app = setup({ folder: true })
  if (app.view.gestures.length) app.swipe()
  assert.equal(app.win.children.length, 0)
  assert.deepEqual(app.copied, [])
})

test('rotation dismisses the card and the next swipe repopulates it once', () => {
  const app = setup()
  app.swipe()
  app.rotate()
  assert.equal(app.win.children.length, 0)
  app.swipe()
  assert.equal(app.labels().filter(label => label === 'Post').length, 1)
})
