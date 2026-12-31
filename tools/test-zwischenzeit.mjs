import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { Script } from 'node:vm'

const folder = new URL('../tweaks/Zwischenzeit/', import.meta.url)
const meta = JSON.parse(readFileSync(new URL('package.json', folder), 'utf8'))
const code = new Script(readFileSync(new URL('tweak.js', folder), 'utf8'), { filename: 'Zwischenzeit/tweak.js' })

// Stand-ins for visible UIKit elements only. The tweak never receives a timer model.
function fixture(hour = 12, minute = 0) {
  let now = new Date(2026, 6, 1, hour, minute).getTime()
  let poll, prefs, toggle
  const badges = [], gone = [], errors = []
  const settings = { seconds: true, active: true }
  class View {
    constructor(kind, frame, parent, value = '') {
      this.kind = kind
      this.frame = frame
      this.parent = parent
      this.value = value
      this.children = []
      if (parent) parent.children.push(this)
    }
    isEqual_(v) { return this === v }
    isKindOfClass_(cls) { return this.kind === cls }
    window() { return win }
    classForCoder() {return {description:()=>this.kind}}
    accessibilityIdentifier(){return this.kind==='UIWindow' && settings.timer!==false ? 'timer' : null}
    superview() { return this.parent }
    isHidden() { return !!this.hidden }
    alpha() { return 1 }
    accessibilityLabel() { return this.value }
    currentTitle() { return this.value }
    accessibilityValue() { return this.value }
    text() { return this.value }
    tag() { return this.marker || 0 }
    bounds() { return [0,0,this.frame[2],this.frame[3]] }
    intrinsicContentSize() { return [90,40] }
    convertRect_toView_([x,y,w,h], parent) {
      for (let p = this; p !== parent; p = p.parent) { x += p.frame[0]; y += p.frame[1] }
      return [x,y,w,h]
    }
    addSubview_(v) { assert(badges.includes(v)); v.parent = this; this.children.push(v) }
  }
  class Badge extends View {
    initWithFrame_(frame) { this.frame = frame; badges.push(this); return this }
    setTag_(tag) { this.marker = tag }
    setText_(text) { this.value = text }
    setHidden_(hidden) { this.hidden = hidden }
    setFrame_(frame) { assert(frame.every(Number.isFinite)); this.frame = frame }
    setUserInteractionEnabled_(enabled) { assert.equal(enabled,false) }
    removeFromSuperview() {
      if (this.parent) this.parent.children = this.parent.children.filter(c => c !== this)
      this.parent = null
    }
    layer() { return this }
    setTextAlignment_() {} setFont_() {} setAdjustsFontSizeToFitWidth_() {}
    setMinimumScaleFactor_() {} setTextColor_() {} setBackgroundColor_() {}
    setCornerRadius_() {} setClipsToBounds_() {}
  }
  const win = new View('UIWindow', [0,0,390,844])
  const walk = v => [v,...v.children.flatMap(walk)]
  const classes = {
    UIApplication: { sharedApplication: () => ({ applicationState: () => settings.active ? 0 : 2 }) },
    UIFont: { monospacedDigitSystemFontOfSize_weight_() {} },
    UIColor: { systemOrangeColor() {}, secondarySystemBackgroundColor() {} },
    UILabel: { alloc: () => new Badge('UILabel') }
  }
  code.runInNewContext({
    cls: name => classes[name] || name,
    views: kind => walk(win).filter(v => v.kind === kind),
    Date: class extends Date { static now() { return now } },
    log: (...args) => errors.push(args),
    pref: key => settings[key],
    onPrefs: fn => { prefs = fn },
    onSwitch: fn => { toggle = fn },
    whenGone: (...args) => gone.push(args),
    every(seconds, fn) { assert.equal(seconds,0.5); assert(!poll); poll = fn; return () => { poll = null } }
  })
  return {
    settings, win, badges, gone, prefs, toggle,
    tab(title) {
      const bar = new View('UITabBar',[0,766,390,78],win,title)
      bar.selectedItem = () => ({ title: () => bar.value })
      return bar
    },
    cell: (y, value='') => new View('UITableViewCell',[12,y,366,90],win,value),
    text: (value, parent=win) => new View('UILabel',parent===win ? [25,185,340,96] : [12,14,100,50],parent,value),
    control: (value, parent) => new View('UIButton',[300,12,52,52],parent,value),
    step(ms=500) { now += ms; if (poll) poll(); assert.deepEqual(errors,[]) },
    labels: () => badges.filter(b => b.parent && !b.hidden).map(b => b.value)
  }
}

test('System surfaces only, a real countdown step is required before displaying an end time', () => {
  assert.equal(meta.app, undefined)
  const s = fixture(), timer = s.text('05:00')
  s.step(0)
  assert.deepEqual(s.labels(), [])
  timer.value = '04:59'
  s.step(1000)
  assert.deepEqual(s.labels(), ['Ende 12:05:00'])
  assert.equal(timer.value, '04:59')
  s.settings.seconds = false
  s.prefs()
  assert.deepEqual(s.labels(), ['Ende 12:05'])
  timer.value = '05:59'
  s.step()
  assert.deepEqual(s.labels(), ['Ende 12:06'])
  timer.value = '00:00'
  s.step()
  assert.deepEqual(s.labels(), [])
})

test('multiple timers stay separate, including pause, extension and resume', () => {
  const s = fixture(), a = s.cell(80), b = s.cell(180)
  const first = s.text('03:00',a), second = s.text('00:10:00',b)
  const button = s.control('Pausieren', a)
  s.step(0)
  first.value = '02:59'; second.value = '00:09:59'
  s.step(1000)
  assert.deepEqual(s.labels(), ['Ende 12:03:00','Ende 12:10:00'])
  assert.equal(s.badges[1].parent,b)
  button.value = 'Fortsetzen'
  second.value = '00:10:59'
  s.step()
  assert.deepEqual(s.labels(), ['Ende 12:11:00'])
  button.value = 'Pause'
  second.value = '00:10:58'
  s.step()
  assert.equal(s.labels().length,1)
  first.value = '02:58'
  s.step()
  assert.equal(s.labels().length,2)
  b.hidden = true
  s.step()
  assert.equal(s.labels().length,1)
  s.step(1000)
  assert.deepEqual(s.labels(), [])
})

test('static, increasing, offscreen and ambiguous values never get a finish label', () => {
  const s = fixture()
  s.text('00:20')
  const up = s.text('10:42'), stopwatch = s.text('02:11,25')
  const hidden = s.text('03:59', s.cell(1000))
  const bogus = s.text('05:67')
  s.step(0)
  up.value='10:43'; stopwatch.value='02:10,25'; hidden.value='03:58'; bogus.value='05:66'
  s.step(1000)
  assert.deepEqual(s.labels(), [])
})

test('accessible cell fallback, midnight, foreground changes and cleanup', () => {
  const s = fixture(23,59), cell = s.cell(150,'٠٢:٠٠')
  s.step(0)
  cell.value = '٠١:٥٩'
  s.step(1000)
  assert.deepEqual(s.labels(), ['Ende 00:01:00 +1'])
  assert.deepEqual(s.gone[0], [s.badges[0],'setHidden:',1])
  s.settings.active = false
  s.step()
  assert.deepEqual(s.labels(), [])
  s.settings.active = true
  s.step()
  assert.deepEqual(s.labels(), [])
  cell.value = '01:58'
  s.step()
  assert.equal(s.labels().length,1)
  s.toggle(false)
  assert.deepEqual(s.labels(), [])
  s.step(2000)
  s.toggle(true)
  cell.value='01:57'
  s.step(1000)
  assert.equal(s.labels().length,1)
  assert.equal(s.badges.length,1)
})

test('a long pause never slides the predicted end into the future', () => {
  const s = fixture(), t = s.text('02:01')
  s.step(0)
  t.value = '02:00'
  s.step(1000)
  assert.equal(s.labels().length,1)
  s.step(1500)
  for (let i=0; i<180; i++) {
    s.step()
    assert.deepEqual(s.labels(),[])
  }
  t.value = '01:59'
  s.step()
  assert.deepEqual(s.labels(),['Ende 12:03:32'])
})

test('German and English accessibility durations and a visible time button', () => {
  const s = fixture()
  const a = s.cell(80,'Noch 1 Stunde, 2 Minuten und 30 Sekunden')
  const b = s.cell(180,'1 minute, 14 seconds remaining')
  const c = s.control('05:00',s.cell(280))
  c.frame = [10,10,110,50]
  const ambiguous = s.cell(380,'Backofen 15 Minuten 5 Sekunden')
  s.step(0)
  a.value = 'Noch 1 Stunde, 2 Minuten und 29 Sekunden'
  b.value = '1 minute, 13 seconds remaining'
  c.value = '04:59'
  ambiguous.value = 'Backofen 15 Minuten 4 Sekunden'
  s.step(1000)
  assert.deepEqual(s.labels().sort(),['Ende 12:01:14','Ende 12:05:00','Ende 13:02:30'])
})

test('unrelated windows cannot display a timer',()=>{
  const s=fixture(),t=s.text('05:00')
  s.settings.timer=false;s.step(0);t.value='04:59';s.step(1000)
  assert.deepEqual(s.labels(),[])
  s.settings.timer=true;s.step(0);t.value='04:58';s.step(1000)
  assert.equal(s.labels().length,1)
  s.settings.timer=false;s.step();assert.deepEqual(s.labels(),[])
})
