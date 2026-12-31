import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'

const read = file => readFileSync(new URL('../tweaks/Zeitwerk/' + file, import.meta.url), 'utf8')
const { prefs } = JSON.parse(read('package.json'))
const defaults = Object.fromEntries(prefs.filter(p => p.key).map(p => [p.key, p.default]))
const options = key => prefs.find(p => p.key === key).options
const source = read('tweak.js')
const section = source.match(/^[ \t]*\/\/ BEGIN PLAN[ \t]*\r?\n([\s\S]*?)^[ \t]*\/\/ END PLAN[ \t]*\r?$/m)
assert.ok(section, 'Zeitwerk/tweak.js must contain the marked plan function')
// Exercise the exact packaged planner without executing any of the SpringBoard UI code.
const zeitwerkPlan = new Function(section[1] + '\nreturn zeitwerkPlan')()

const portrait = { width:390, height:844, top:47, bottom:34, date:[15,75,360,24], clock:[15,99,360,113] }
const morning = new Date(2024, 1, 29, 7, 5, 9)
const normal = { level:63, charging:false }
const plan = (changes={}, env=portrait, now=morning, battery=normal) =>
  zeitwerkPlan({ ...defaults, ...changes }, env, now, battery)
const right = f => f[0]+f[2]
const bottom = f => f[1]+f[3]
const middle = f => f[0]+f[2]/2

function checkFrames(layout, env, context) {
  const panel = layout.back
  const rows = [layout.time, layout.date, layout.bar, layout.power].filter(Boolean)
  const fail = () => JSON.stringify({ context, env, layout })
  if (!(panel[0]>=0 && right(panel)<=env.width && panel[1]>=env.top &&
        bottom(panel)<=env.height-env.bottom)) assert.fail(fail())
  for (const { frame:f } of rows) {
    if (!(f.length===4 && f.every(Number.isFinite) && f[2]>0 && f[3]>0 &&
          f[0]>=10 && right(f)<=env.width-10 && f[1]>=env.top && bottom(f)<=env.height-env.bottom &&
          f[0]>=panel[0] && right(f)<=right(panel) && f[1]>=panel[1] && bottom(f)<=bottom(panel))) {
      assert.fail(fail())
    }
  }
  if (layout.bar && layout.power && right(layout.bar.frame)>=layout.power.frame[0]) assert.fail(fail())
}

test('published defaults produce a coherent portrait layout at local time', () => {
  const out = plan()
  assert.equal(out.time.text, '07:05')
  assert.equal(out.date.text, 'Donnerstag, 29. Februar')
  assert.equal(out.power.text, '63 %')
  assert.equal(out.bar.level, 63)
  assert.equal(out.time.frame[0], defaults.inset)
  assert.equal(out.date.align, out.time.align)
  assert.equal(bottom(out.date.frame) + defaults.gap, out.time.frame[1])
  assert.equal(bottom(out.time.frame) + defaults.gap, out.power.frame[1])
  assert.equal(out.opacity, defaults.opacity/100)
  checkFrames(out, portrait)
})

test('midnight, noon, padding, seconds and every separator', () => {
  const formats = [
    [0, '24 h', '00:05:09'], [0, '12 h mit AM/PM', '12:05:09 AM'],
    [12, '12 h mit AM/PM', '12:05:09 PM'], [23, '12 h mit AM/PM', '11:05:09 PM'],
    [13, '12 h', '01:05:09'], [23, '24 h', '23:05:09']
  ]
  for (const [hour,timeStyle,expected] of formats) {
    const now = new Date(2026,0,1,hour,5,9)
    assert.equal(plan({ timeStyle, seconds:true }, portrait, now).time.text, expected)
  }
  for (const [separator,expected] of Object.entries({Doppelpunkt:'7:05:09', Punkt:'7·05·09', Abstand:'7 05 09', Kompakt:'70509'})) {
    assert.equal(plan({ separator, padded:false, seconds:true }).time.text, expected)
  }
})

test('ISO weeks follow the local calendar across both year boundaries and DST', () => {
  for (const [year,month,day,week] of [
    [2015,12,31,53], [2016,1,3,53], [2016,1,4,1], [2018,12,31,1],
    [2021,1,1,53], [2024,3,31,13], [2024,4,1,14], [2024,10,27,43],
    [2024,10,28,44], [2025,12,29,1], [2027,1,1,53]
  ]) {
    for (const hour of [0,23]) {
      const now = new Date(year,month-1,day,hour,5)
      const out = plan({ dateStyle:'Eigener Text', week:true },portrait,now)
      assert.equal(out.date.text, 'KW '+week, now.toString())
    }
  }
})

test('date formats, optional caption, control characters, empty rows and Unicode', () => {
  const expected = {Lang:'Donnerstag, 29. Februar', Kurz:'Do · 29. Feb', Numerisch:'29.02.2024',
    Wochentag:'Donnerstag', Monat:'29. Februar', ISO:'2024-02-29'}
  for (const [dateStyle,text] of Object.entries(expected)) assert.equal(plan({dateStyle}).date.text,text)
  assert.equal(plan({dateStyle:'ISO',caption:'  Grüße\n\tWelt ',caps:true,week:true}).date.text,
    '2024-02-29 · GRÜSSE WELT · KW 9')
  const own = {dateStyle:'Eigener Text'}
  assert.equal(plan({...own,caption:'\t\n '}).date,null)
  assert.equal(plan({...own,caption:'😀'.repeat(60)}).date.text,'😀'.repeat(56))
  assert.deepEqual(plan(own).time.frame,plan({datePosition:'Aus'}).time.frame)
})

test('date above, below, hidden or retained by iOS with separate offsets and alignments', () => {
  const below = plan({datePosition:'Unter der Uhr'})
  assert.equal(bottom(below.time.frame)+defaults.gap,below.date.frame[1])
  assert.equal(bottom(below.date.frame)+defaults.gap,below.power.frame[1])
  const apple = plan({datePosition:'Apple',dy:-120})
  assert.equal(apple.date,null)
  assert(apple.time.frame[1]>=bottom(portrait.date))
  assert(apple.back[1]>=bottom(portrait.date), 'background may not cover the native date')
  assert.equal(plan({datePosition:'Aus'}).date,null)
  const baseline = plan({align:'Mitte',dateAlign:'Rechts',batteryAlign:'Links',dy:20})
  const moved = plan({align:'Mitte',dateAlign:'Rechts',batteryAlign:'Links',dy:20,
    dateX:-8,dateY:-4,timeX:12,timeY:2,powerX:10,powerY:8})
  assert.equal(right(moved.date.frame),portrait.width-defaults.inset-8)
  assert.equal(middle(moved.time.frame),portrait.width/2+12)
  assert.equal(moved.bar.frame[0],defaults.inset+10)
  for(const [key,offset] of Object.entries({date:-4,time:2,bar:8,power:8})) {
    assert.equal(moved[key].frame[1]-baseline[key].frame[1],offset)
  }
  assert.equal(moved.date.align,'Rechts')
  assert.equal(moved.time.align,'Mitte')
  checkFrames(moved,portrait)
})

test('group moves apply to all rows including independently aligned date and battery', () => {
  const at = (frame,align) => align==='Links' ? frame[0] : align==='Mitte' ? middle(frame) : right(frame)
  for (const align of options('align')) for (const dateAlign of options('dateAlign')) {
    for (const batteryAlign of options('batteryAlign')) {
      const config = {align,dateAlign,batteryAlign}
      const before = plan(config)
      const after = plan({...config,dx:12,dy:18})
      for (const key of ['time','date','bar','power']) {
        assert.equal(after[key].frame[1]-before[key].frame[1],18)
      }
      assert.equal(after.date.align,dateAlign==='Wie Uhr' ? align : dateAlign)
      for (const key of ['time','date']) {
        assert.equal(at(after[key].frame,after[key].align)-at(before[key].frame,before[key].align),12)
      }
      const a = batteryAlign==='Wie Uhr' ? align : batteryAlign
      const powerFrame = out => [out.bar.frame[0],0,right(out.power.frame)-out.bar.frame[0]]
      const expected = {Links:defaults.inset, Mitte:portrait.width/2, Rechts:portrait.width-defaults.inset}
      assert.equal(at(powerFrame(after),a),expected[a]+12)
    }
  }
})

test('fitting trades clock size for other rows and recovers space when they disappear', () => {
  const tight = {...portrait, clock:[15,99,360,88]}
  const out = plan({size:176},tight)
  assert(out.time.size < defaults.size)
  assert(bottom(out.power.frame)<=bottom(tight.clock)+5)
  assert.equal(plan({size:176,fit:false},tight).time.size,176)
  const noPower = plan({size:176},tight,morning,null)
  assert(noPower.time.size > out.time.size)
  assert.deepEqual(noPower,plan({size:176,battery:'Aus'},tight))
  const plain = plan({size:176,battery:'Aus',datePosition:'Aus'},tight)
  assert(plain.time.size>noPower.time.size)
  checkFrames(plain,tight)
})

test('fitting compresses gaps before the date, clock or charge level can reach the widgets', () => {
  for (const datePosition of ['Über der Uhr','Unter der Uhr']) {
    for (const clockHeight of [113,88,68,48]) {
      const env = {...portrait, clock:[15,99,360,clockHeight]}
      const config = {datePosition, dateSize:36, powerSize:26, gap:24, fit:true}
      const out = plan(config,env)
      const [first,second] = datePosition==='Über der Uhr' ? [out.date,out.time] : [out.time,out.date]
      assert(bottom(first.frame)<=second.frame[1])
      assert(bottom(second.frame)<=Math.min(out.bar.frame[1],out.power.frame[1]))
      for (const row of [out.date,out.time,out.bar,out.power]) {
        assert(bottom(row.frame)<=bottom(env.clock)+5)
      }
      checkFrames(out,env,config)
    }
  }
})

test('missing or invalid battery values reserve no space, zero is a true measurement', () => {
  const empty = plan({battery:'Aus'})
  for (const value of [null, {}, ...[-1,101,NaN,Infinity,null,'0'].map(level=>({level,charging:true}))]) {
    assert.deepEqual(plan({},portrait,morning,value),empty)
  }
  const zero = plan({},portrait,morning,{level:0})
  assert.equal(zero.bar.level,0)
  assert.equal(zero.power.text,'0 %')
  assert.equal(zero.bar.color,'#FF6961')
})

test('battery display modes, low-level threshold and charging precedence', () => {
  const power = (level,charging,opts={}) => plan(opts,portrait,morning,{level,charging})
  const accent = power(21,false).bar.color
  assert.equal(power(20,false).bar.color,'#FF6961')
  assert.equal(power(20,false,{warning:false}).bar.color,accent)
  assert.equal(power(20,true).bar.color,'#64ED96')
  assert.equal(power(20,true,{charge:false}).bar.color,'#FF6961')
  assert.equal(power(20,true,{charge:false}).power.text,'20 %')
  const percent = power(100,true,{battery:'Prozent'})
  assert.equal(percent.power.text,'↯ 100 %')
  assert.equal(percent.power.color,'#64ED96')
  assert.equal(percent.bar,null)
  assert.equal(plan({battery:'Nur Balken'}).power,null)
  assert.equal(plan({battery:'Segmente'}).bar.segments,10)
  assert.equal(plan({battery:'Balken'}).bar.segments,1)
})

test('hidden battery components do not affect the rest of the layout', () => {
  const percent = {battery:'Prozent',powerSize:11}
  assert.deepEqual(plan({...percent,barSize:14,barWidth:240}),plan({...percent,barSize:3,barWidth:44}))
  const bar = {battery:'Nur Balken',barSize:3}
  assert.deepEqual(plan({...bar,powerSize:26}),plan({...bar,powerSize:11}))
})

test('palette overrides, invalid custom colors and panel opacity', () => {
  const own = plan({palette:'Eigene',ink:'123456',sub:'#ABCDEF',accent:'000000',opacity:35})
  assert.deepEqual([own.time.color,own.date.color,own.bar.color],['#123456','#ABCDEF','#000000'])
  assert.equal(own.opacity,0.35)
  const fallback = plan({palette:'Eigene',ink:'f00',sub:'',accent:'1234567'})
  assert.equal(fallback.time.color,plan().time.color)
  assert.equal(fallback.date.color,plan().date.color)
  assert.equal(fallback.bar.color,plan().bar.color)
  for (const palette of options('palette')) {
    const out=plan({palette})
    for (const row of [out.date,out.time,out.power,out.bar]) assert.match(row.color,/^#[a-f0-9]{6}$/i)
  }
})

test('portrait widths, insets, modes and extreme manual offsets stay inside safe bounds', () => {
  const sizes = [portrait, {width:320,height:568,top:20,bottom:0,clock:[0,80,320,86],date:null},
    {width:440,height:956,top:62,bottom:34,clock:[24,122,392,158],date:[24,94,392,26]}]
  const limits = edge => Object.fromEntries(prefs.filter(p=>p.kind==='slider').map(p=>[p.key,p[edge]]))
  for (const env of sizes) for (const sliders of [{}, limits('min'), limits('max')]) {
    for (const align of options('align')) for (const datePosition of options('datePosition')) {
      for (const battery of options('battery')) for (const fit of [true,false]) {
        const config = {...sliders,align,datePosition,battery,fit}
        const out = plan(config,env,morning,{level:100,charging:true})
        checkFrames(out,env,config)
        if (out.date) assert.equal(out.date.align,align)
        if (out.power && !out.bar) assert.equal(out.power.align,align)
      }
    }
  }
})
