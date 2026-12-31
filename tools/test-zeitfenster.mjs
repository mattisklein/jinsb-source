import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { Script } from 'node:vm'

const folder=new URL('../tweaks/Zeitfenster/',import.meta.url)
const meta=JSON.parse(readFileSync(new URL('package.json',folder),'utf8'))
const script=new Script(readFileSync(new URL('tweak.js',folder),'utf8'))

function make({durations=true, hour=12, title='Warteschlange'}={}) {
  let now=new Date(2026,6,1,hour,0).getTime(), poll, toggle
  const hooks={}, logs=[], settings={track:'3:30',rest:'2:00'}
  class View {
    constructor(kind,frame,parent,text='') {
      this.kind=kind;this.children=[];this.frame=frame;this.value=text
      if (parent) parent.addSubview_(this)
    }
    initWithFrame_(f){this.frame=f;return this}
    bounds(){return [0,0,this.frame[2],this.frame[3]]}
    convertRect_toView_(){return this.frame}
    window(){return win}
    isKeyWindow(){return true}
    safeAreaInsets(){return [50,0,30,0]}
    superview(){return this.parent || null}
    isDescendantOfView_(view){return this.parent===view}
    addSubview_(v){v.removeFromSuperview();v.parent=this;this.children.push(v)}
    removeFromSuperview(){if(this.parent)this.parent.children=this.parent.children.filter(c=>c!==this);this.parent=null}
    isHidden(){return !!this.hidden}
    alpha(){return 1}
    isEqual_(v){return this===v}
    text(){return this.value}
    titleLabel(){return this}
    currentTitle(){return this.value}
    accessibilityValue(){return this.ax}
    accessibilityLabel(){return this.value}
    layer(){return this}
    setTitle_forState_(s){this.value=s}
    setText_(s){this.value=s}
    setFrame_(f){this.frame=f}
    setTag_(n){this.marker=n}
    tag(){return this.marker}
    setDate_(d){this.time=d}
    date(){return this.time}
    setUserInteractionEnabled_(x){assert.equal(x,false)}
    addTarget_action_forControlEvents_(receiver,action,event){
      assert.equal(event,64)
      this.click=()=>hooks[receiver.kind+'.'+action](receiver,()=>assert.fail('wrong receiver'))
    }
    setBackgroundColor_(){} setCornerRadius_(){} setClipsToBounds_(){}
    setFont_(){} setTitleColor_forState_(){} setTextColor_(){} setTextAlignment_(){}
    setAdjustsFontSizeToFitWidth_(){} setDatePickerMode_(){} setPreferredDatePickerStyle_(){}
  }
  const win=new View('window',[0,0,390,844])
  const text=(s,y)=>new View('UILabel',[20,y,175,25],win,s)
  const cell=y=>new View('UITableViewCell',[10,y,370,60],win)
  const heading=text(title,70)
  cell(110);text('A',120)
  const rest=text(durations?'−1:00':'',138)
  const next=text('Als Nächstes in der Warteschlange',180)
  const first=cell(220), second=cell(290), third=cell(360)
  const durationsUI=[text(durations?'2:00':'',225),text(durations?'4:00':'',295),text(durations?'2:30':'',365)]
  const play=new View('UIButton',[150,730,40,44],win,'Pausieren')
  const walk=v=>[v,...v.children.flatMap(walk)], views=k=>walk(win).filter(v=>v.kind===k)
  const color={colorWithAlphaComponent_(){return color}}
  const special={
    UIApplication:{sharedApplication:()=>({applicationState:()=>0})},
    UIColor:new Proxy({},{get:()=>()=>color}),UIFont:{systemFontOfSize_weight_(){}},
    NSDate:{dateWithTimeIntervalSince1970_:value=>({timeIntervalSince1970:()=>value})}
  }
  script.runInNewContext({
    cls:k=>special[k] || {alloc:()=>new View(k)},views,
    hook(k,selector,fn){hooks[k+'.'+selector]=fn;return true},
    Date:class extends Date { constructor(...a){super(...(a.length?a:[now]))} static now(){return now} },
    every(s,fn){poll=fn;return ()=>{poll=null}},after(s,fn){fn()},log(...a){logs.push(a)},
    onSwitch(fn){toggle=fn},pref:k=>settings[k],onPrefs(){},whenGone(){}
  })
  const badge=()=>views('UIButton').find(b=>b.parent===win && b!==play)
  const line=()=>views('UIView').find(v=>v.frame[3]===2)
  function choose(minutes, guess=false) {
    badge().click()
    const picker=views('UIDatePicker')[0]
    picker.time={timeIntervalSince1970:()=>now/1000+60*minutes}
    if(guess) views('UIButton').find(b=>b.value.startsWith('Fehlende')).click()
    views('UIButton').find(b=>b.value==='Übernehmen').click()
    assert.deepEqual(logs,[])
  }
  return {badge,line,choose,heading,next,rest,first,second,third,play,durationsUI,toggle,hooks,
    tick(ms=1000){now+=ms;if(poll)poll();assert.deepEqual(logs,[])}}
}

test('Spotify queue offers a picker, uses remaining time and updates on reorder',()=>{
  assert.equal(meta.app,'com.spotify.client')
  const s=make()
  assert.equal(s.badge().value,'Abfahrt wählen')
  s.choose(6)
  assert.equal(s.badge().value,'12:06 · 1 Titel')
  assert.equal(s.line().frame[1],278)
  s.durationsUI[1].value='2:30';s.durationsUI[2].value='4:00'
  s.tick()
  assert.equal(s.line().frame[1],348)
  s.rest.value='2:15 / 5:00'
  s.tick()
  assert.equal(s.badge().value,'12:06 · 1 Titel')
  s.toggle(false)
  assert(!s.badge() && !s.line())
  s.toggle(true)
  assert(s.line())
})

test('incomplete timing data requires explicit opt-in and a pause costs time',()=>{
  const s=make({durations:false})
  s.choose(6)
  assert.match(s.badge().value,/Restzeit fehlt/)
  assert(!s.line())
  s.choose(6,true)
  assert.equal(s.badge().value,'≈ 12:06 · 1 Titel')
  for(let i=0;i<38;i++)s.tick()
  assert.equal(s.line().frame[1],278)
  s.play.value='Abspielen'
  for(let i=0;i<32;i++)s.tick()
  assert.equal(s.line().frame[1],218)
  s.tick(300000)
  assert(!s.line())
  assert.equal(s.badge().value,'Zeit erreicht')
})

test('missing durations, partial lists and non-queue screens never guess a boundary',()=>{
  const s=make({title:'Album'})
  assert(!s.badge())
  s.heading.value='Queue';s.tick()
  s.durationsUI[0].value=''
  s.choose(5)
  assert.match(s.badge().value,/Titellänge fehlt/)
  assert(!s.line())
  s.next.hidden=true;s.tick()
  assert.equal(s.badge().value,'Zum Anfang scrollen')
  s.heading.hidden=true;s.tick()
  assert(!s.badge())
})

test('rollover at midnight and a longer budget than the visible portion',()=>{
  const s=make({hour:23})
  s.choose(70)
  assert.equal(s.badge().value,'00:10 · ≥ 3 Titel')
})
