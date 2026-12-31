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
    initWithFrame_: frame => { fields.frame=frame; return obj }, layer: () => obj,
    contentView: () => obj,
    addAnimation_forKey_(value, key) { (fields.animations ||= []).push(key) },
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

function setup({ folder = false, metadata = {}, native = false, settings = {}, image = null, badge = null, width = 390, height = 844 } = {}) {
  const win = ui('UIWindow')
  const icon = ui('SBIcon', { isFolder: folder, applicationBundleID: 'de.demo.post', displayName: 'Post' })
  const view = ui('SBIconView', { window: win, icon, iconImageView: ui('imageView', { image }) })
  win.bounds=()=>[0,0,width,height]
  if (badge) {
    icon.fields.application=ui('SBApplication', { badgeValue:badge, 'setBadgeValue:':true })
  }
  const hooks = new Map(), copied = []
  const color = { colorWithAlphaComponent_: () => color }
  const classes = {
    LSApplicationProxy: ui('proxy', { 'applicationProxyForIdentifier:': ui('app', metadata) }),
    UIColor: new Proxy({}, { get: () => () => color }),
    UIFont: { systemFontOfSize_weight_: () => ({}) },
    UIImage: { systemImageNamed_: name => name },
    UIPasteboard: { generalPasteboard: () => ({ setString_: text => copied.push(text), setImage_: item => copied.push(item) }) },
  }
  const opened = [], shared = [], effects = []
  if (native) {
    const host=ui('host',{'presentViewController:animated:completion:':true})
    host.presentViewController_animated_completion_ = vc => shared.push(vc)
    win.fields.rootViewController=host
    const workspace=ui('workspace',{'openApplicationWithBundleID:':true,'openURL:':true})
    workspace.openApplicationWithBundleID_=id=>{opened.push(id);return true}
    workspace.openURL_=url=>{opened.push(url);return true}
    classes.LSApplicationWorkspace=ui('ws', {defaultWorkspace:workspace})
    classes.NSURL=ui('url',{'URLWithString:':v=>v})
    classes.UIActivityViewController={alloc:()=>({ initWithActivityItems_applicationActivities_:items=>items[0] })}
    classes.UIGlassEffect=ui('glass',{'effectWithStyle:':style=>{effects.push(style);return 'glass'}})
    classes.UICornerConfiguration=ui('curve',{'capsuleConfigurationWithMaximumRadius:':r=>r})
    classes.CASpringAnimation=classes.CABasicAnimation=ui('anim',{'animationWithKeyPath:':()=>ui('animation')})
  }
  let toggle, resize, finish
  script.runInNewContext({
    cls: name => classes[name] ?? { alloc: () => ui(name) },
    views: name => name === 'SBIconView' ? [view] : [],
    hook(name, action, fn) { hooks.set(name + '.' + action, fn); return true },
    onSwitch(fn) { toggle = fn },
    pref: key => settings[key] ?? (key !== 'animate'),
    log() {}, onPrefs() {}, whenGone() {}, every() {},
    after(seconds, fn) {
      if (seconds === 0.01) fn()
      if (seconds === 0.65) resize = fn
      if (seconds === 0.21) finish = fn
    },
  })
  const walk = elem => [elem, ...elem.children.flatMap(walk)]
  const fire = elem => hooks.get(elem.target.kind + '.' + elem.action)(elem.target, () => {})
  return {
    win, view, toggle, copied, opened, shared, effects,
    finish:()=>finish(), tree:()=>walk(win),
    down:()=>fire(walk(win).flatMap(v=>v.gestures).find(g=>g.fields.direction===8)),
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

test('native regular glass and two springs render inside the safe area, then swipe-down dismisses', () => {
  for (const [width,height] of [[320,568],[393,852],[844,390]]) {
    const app = setup({native:true,settings:{animate:true},width,height})
    app.swipe()
    assert.deepEqual(app.effects,[0])
    const panel=app.tree().find(v=>v.fields.effect==='glass')
    const [x,y,w,h]=panel.fields.frame
    assert(x>0 && y>0 && x+w<width && y+h<height)
    assert.deepEqual(panel.fields.animations,['appinfo.transform.translation.y','appinfo.transform.scale'])
    app.down()
    app.finish()
    assert.equal(app.win.children.length,0)
  }
})

test('actions only run when tapped and target the app chosen by the swipe', () => {
  const app = setup({native:true,metadata:{itemID:123456,vendorName:'Studio',minimumSystemVersion:'18.0'}})
  app.swipe()
  assert.deepEqual(app.opened,[])
  assert.deepEqual(app.shared,[])
  app.tap('App-Link kopieren')
  const url = 'https://apps.apple.com/app/id123456'
  assert.deepEqual(app.copied,[url])
  app.tap('App-Link teilen')
  assert.deepEqual(app.shared,[url])
  app.swipe()
  app.tap('Im App Store öffnen')
  app.swipe()
  app.tap('App öffnen')
  assert.deepEqual(app.opened,[url,'de.demo.post'])
})

test('an app without a numeric Store ID gets a search and shareable text', () => {
  const app = setup({native:true,metadata:{itemID:'not-a-number'}})
  app.swipe()
  app.tap('App-Infos teilen')
  assert(app.shared[0].includes('de.demo.post'))
  app.swipe()
  app.tap('Im App Store suchen')
  assert.deepEqual(app.opened,['https://apps.apple.com/de/search?term=Post'])
})

test('storage totals exclude duplicate cache, clipboard reflects current badge and technical settings', () => {
  const metadata={diskUsage:ui('usage',{staticUsage:3000000,dynamicUsage:4000000,cacheUsage:2000000}),
    itemID:123456,minimumSystemVersion:'17.3',teamID:'DEMO',vendorName:'Teststudio',bundleVersion:'55'}
  const app = setup({native:true,metadata,image:'sample',badge:'7'})
  app.swipe()
  for (const value of ['7,0 MB','2,0 MB','DEMO','17.3','7','55','Teststudio']) assert(app.labels().includes(value),value)
  app.tap('Build kopieren')
  app.tap('App-Icon kopieren')
  assert.deepEqual(app.copied,['55','sample'])
  app.tap('Kennzeichen entfernen')
  app.tap('Alle Infos kopieren')
  assert(app.copied[2].includes('Kennzeichen · 0'))
  const limited=setup({native:true,metadata,settings:{storage:false,technical:false}})
  limited.swipe()
  for (const value of ['7,0 MB','2,0 MB','DEMO','17.3']) assert(!limited.labels().includes(value))
})

test('long technical values get a full width row and content stays inside a narrow card',()=>{
  const developer='Internationales Studio für Gestaltung und Bildbearbeitung'
  const a=setup({width:320,height:568,native:true,settings:{contrast:'Hoher Kontrast'},metadata:{vendorName:developer,executableArchitectures:['arm64','arm64e']}})
  a.swipe()
  assert.deepEqual(a.effects,[])
  const row=a.tree().find(v=>v.fields.accessibilityLabel==='Entwickler kopieren')
  const labels=row.children.filter(v=>v.kind==='UILabel')
  assert.equal(labels[1].fields.text,developer)
  assert(labels[0].fields.frame[1]+labels[0].fields.frame[3]<=labels[1].fields.frame[1]+1)
  assert.equal(labels[1].fields.frame[2],row.fields.frame[2])
  const scroll=a.tree().find(v=>v.kind==='UIScrollView')
  for(const item of scroll.children){
    const [x,y,w,h]=item.fields.frame
    assert(x>=0&&y>=0&&x+w<=scroll.fields.contentSize[0]&&y+h<=scroll.fields.contentSize[1])
  }
})
