import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Script } from 'node:vm'
import { readFileSync } from 'node:fs'

const read = f=>readFileSync(new URL('../tweaks/Sekundentipp/'+f,import.meta.url),'utf8')
const script = new Script(read('tweak.js'),{filename:'Sekundentipp/tweak.js'})
const meta=JSON.parse(read('package.json'))
const move='io.github.mattisklein.seconds.offset', glide=move+'.glide'
const shift=v=>v.animations.get(move)?.f.toValue||0

function setup({text='21:43',identifier='bell.slash.fill',kind='STUIStatusBarStringView',settings={},
   rect=[49,21,46,22],bounds=[0,0,402,874],lock=false,ancestor='STUIStatusBarForegroundView',
   start=new Date(2026,0,12,21,43,7,500).getTime(),prominent=null,events=true,
   secondary=[100,25,14,14],clockHidden=false,bellHidden=false,parentInteractive=true,reduce=false,secondsWidth=26,fontSize=17,island=0,guide=0}={}) {
  let prefs,switched,hook,moved,locked=lock,scans=0
  let now=start
  const callbacks=new Map()
  const state={awake:true,cover:false,editing:false,transitioning:false,passcode:false,alwaysOn:false}
  const queued=[],timers=[],calls=[],fallbacks=[],registered=[],clocks=[]
  const ink={name:'white'}
  function native(fields) {
    return {respondsToSelector_:s=>s in fields,call:(s,...args)=>typeof fields[s]==='function'?fields[s](...args):fields[s]}
  }
  const face=native({pointSize:fontSize,lineHeight:fontSize+4})
  const guides=guide?[native({identifier:'leadingRegion',layoutFrame:[0,0,guide,56]})]:[]
  function ui(k,props={}) {
    const f={frame:bounds,interactive:true,...props}, children=[]
    const obj=new Proxy({
      kind:k,f,children,animations:new Map(),layer:()=>obj,
      addAnimation_forKey_(a,key){obj.animations.set(key,a)},
      removeAnimationForKey_(key){obj.animations.delete(key)},
      font:()=>face,intrinsicContentSize:()=>k===kind?[f.frame[2],f.frame[3]]:[secondsWidth,21],
      ...native({classForCoder:native({description:k}),font:face,text:()=>f.text,
        clipsToBounds:()=>f.clips,usesEditingLayout:()=>state.editing,
        timeView:()=>f.clock,date:()=>f.date,displayDate:()=>f.displayDate,textLabel:()=>f.textLabel,
        lineHeight:fontSize+4,layoutGuides:k===ancestor?guides:[],
        'removeAnimationForKey:':key=>obj.animations.delete(key),
        safeAreaInsets:[59,0,34,0],intrinsicContentSize:()=>obj.intrinsicContentSize(),
        accessibilityIdentifier:()=>f.id,accessibilityLabel:()=>f.accessibilityLabel,
        'setHidden:':x=>obj.setHidden_(x)}),
      initWithFrame_:r=>{f.frame=r;return obj},initWithActivityIndicatorStyle_:()=>obj,
      addSubview_(v){v.removeFromSuperview();children.push(v);v.parent=obj},superview:()=>obj.parent,
      subviews:()=>children.slice(),removeFromSuperview(){if(obj.parent)obj.parent.children.splice(obj.parent.children.indexOf(obj),1);obj.parent=null},
      initWithTarget_action_(v,a){obj.target=v;return obj},
      addGestureRecognizer_(g){g.owner=obj;obj.recognizer=g},
      view:()=>obj.owner,isEnabled:()=>!!f.enabled,state:()=>f.state,locationInView_:()=>f.point,
      isEqual_:v=>v===obj,tag:()=>f.tag,
      bounds:()=>[0,0,...f.frame.slice(2)],window:()=>obj===win?obj:obj.parent?.window(),
      isHidden:()=>!!f.hidden,alpha:()=>f.alpha??1,isUserInteractionEnabled:()=>f.interactive,
      textColor:()=>ink,text:()=>f.text,convertRect_toView_:(r,dest)=>{
        if (obj===win && dest?.kind===hostKind) return [r[0]-dest.f.frame[0],r[1]-dest.f.frame[1],r[2],r[3]]
        return obj===win||k===ancestor?r:f.frame
      }
    },{get(t,key){if(typeof key==='string' && /^set[A-Z][a-zA-Z]*_$/.test(key))return value=>{
      if(k===kind && ['setText_','setHidden_','setFont_','setFrame_','setTransform_'].includes(key))assert.fail('native clock must stay intact')
      if(k==='STUIStatusBarImageView' && ['setFrame_','setTransform_'].includes(key))assert.fail('do not move model frames')
      f[key[3].toLowerCase()+key.slice(4,-1)]=value
    };return t[key]}})
    return obj
  }
  const hostKind=prominent?.legacy?'SBFLockScreenDateView':'CSProminentDisplayView'
  const win=ui('UIWindow'), bar=ui(ancestor,{interactive:parentInteractive})
  const clock=ui(kind,{text,frame:rect,hidden:clockHidden,interactive:false})
  const bell=ui('STUIStatusBarImageView',{frame:secondary,id:identifier,hidden:bellHidden})
  win.addSubview_(bar);bar.addSubview_(clock);bar.addSubview_(bell);clocks.push(clock)
  if(island)bar.addSubview_(ui('DynamicIslandView',{frame:[island,12,402-island*2,36]}))
  const host=ui(hostKind,{frame:prominent?.host||bounds})
  const big=ui('CSProminentTimeView',{frame:prominent?.rect||[0,89,402,324],text:prominent?.text})
  if(prominent){
    win.addSubview_(host);host.addSubview_(big)
    if(!prominent.fallback)host.f.clock=big
    clocks.push(host,big)
  }
  const selectors=events?native({'instancesRespondToSelector:':()=>true}):{}
  const cls=k=>{
    if(k==='AXSettings')return native({sharedInstance:native({reduceMotionEnabled:reduce})})
    if(k==='CABasicAnimation')return {animationWithKeyPath_:path=>ui('CABasicAnimation',{path})}
    if(k==='SBLockScreenManager')return native({sharedInstance:native({isUILocked:()=>locked,isPasscodeViewVisible:()=>state.passcode})})
    if(k==='SBCoverSheetPresentationManager')return native({sharedInstance:native({isPresented:()=>state.cover,isTransitioning:()=>state.transitioning})})
    if(k==='SBBacklightController')return native({sharedInstance:native({screenIsOn:()=>state.awake,isAlwaysOn:()=>state.alwaysOn})})
    if(k==='UIColor')return {whiteColor:()=>ink,clearColor:()=>null,colorWithRed_green_blue_alpha_:(...rgba)=>rgba}
    if(k==='UIGlassEffect')return prominent?.noGlass?null:native({'effectWithStyle:':style=>({style})})
    if(['CSProminentTimeView','CSProminentDisplayView','SBFLockScreenDateView'].includes(k))
      return prominent && (k===hostKind || k==='CSProminentTimeView')?selectors:null
    if(k==='UIFont')return {monospacedDigitSystemFontOfSize_weight_:(n,w)=>({n,w,mono:true}),systemFontOfSize_weight_:n=>({n})}
    if((k==='STUIStatusBarStringView'||k==='_UIStatusBarStringView') && k!==kind)return null
    return {...(k===kind?selectors:{}),alloc:()=>ui(k)}
  }
  script.runInNewContext({
    cls,device:{model:'iPhone 18 Pro',scale:3},Date:class extends Date {static now(){return now}},
    views:k=>{scans++;return clocks.filter(c=>c.kind===k && c.window())},
    hook:(k,s,fn)=>{
      registered.push(k+'.'+s);callbacks.set(k+'.'+s,fn)
      if(s==='didMoveToWindow' && k===kind)moved=fn
      if(s==='endRefreshing')hook=fn
      return true
    },
    after:(delay,fn)=>queued.push({fn,delay,due:now+Math.round(delay*1000)}),every:(delay,fn)=>{
      const timer={delay,fn,active:true};timers.push(timer);return ()=>{timer.active=false}
    },
    whenGone:(v,s,val)=>fallbacks.push([v,s,val]),
    onPrefs:fn=>prefs=fn,onSwitch:fn=>switched=fn,pref:k=>settings[k],
  })
  const walk=v=>[v,...v.children.flatMap(walk)],buttons=()=>walk(win).filter(v=>v.kind==='UIButton')
  const button=()=>buttons()[0],clip=()=>button()?.children[0],display=()=>clip()?.children[0]
  const labels=()=>!clip() || clip().f.hidden || clip().f.alpha===0 ? []:[display().f.text]
  function gesture(b,state,point=[12,10]){
    assert.ok(b);const g=b.recognizer;Object.assign(g.f,{state,point})
    hook(g.target,()=>calls.push('forward'))
  }
  function tap(b=button()){gesture(b,3)}
  function secondBar(){
    const next=ui(ancestor)
    const v=ui(kind,{text:'21:43',frame:rect,interactive:false})
    win.addSubview_(next);next.addSubview_(v);clocks.push(v)
    moved(v,()=>{})
    return {bar:next,clock:v}
  }
  function flushAttach(delay=0){
    for(const entry of queued.filter(t=>t.delay===delay)){queued.splice(queued.indexOf(entry),1);entry.fn()}
  }
  function tick(ms=1000){
    now+=ms
    const queue=queued.splice(0)
    for(const t of timers.slice())if(t.active)t.fn()
    for(const t of queue)t.fn()
  }
  function advance(ms) {
    const end=now+ms
    for(;;) {
      queued.sort((a,b)=>a.due-b.due)
      if (!queued.length || queued[0].due>end) break
      const task=queued.shift()
      now=task.due
      task.fn()
    }
    now=end
  }
  function change(v,text,key='setText:'){
    const apply=()=>{v.f.text=text}
    const setter=callbacks.get(v.kind+'.'+key)
    if(setter)setter(v,apply,text)
    else apply()
  }
  return {win,bar,bell,clock,button,buttons,face,clip,display,tap,tick,labels,switched,prefs,settings,registered,
    host,big,state,advance,change,badge:()=>host.children.find(v=>v.kind==='UIView'),jump:t=>{now=t;prefs()},
    timers,queued,fallbacks,calls,gesture,secondBar,flushAttach,notifyMove:()=>moved(clock,()=>{}),
    setWidth:x=>secondsWidth=x,scans:()=>scans,lock:v=>{locked=v},ui,
    unrelated:()=>hook(ui('UIRefreshControl',{tag:17388043}),()=>calls.push('forward')),
    replace:()=>{clock.removeFromSuperview();const replacement=ui(kind,{text:'21:43',frame:[49,21,46,22]});bar.addSubview_(replacement);clocks.push(replacement);return replacement}}
}

test('Seconds stays in SpringBoard under its independent id and uses an independent receiver',()=>{
  assert.equal(meta.id,'io.github.mattisklein.seconds.bar');assert.equal(meta.version,'0.4.0')
  assert.equal(meta.name,'Seconds');assert.equal(meta.app,undefined)
  assert.equal(meta.prefs.find(v=>v.key==='hideSilent').default,false)
  const a=setup()
  assert.deepEqual(a.registered,['UIRefreshControl.endRefreshing','STUIStatusBarStringView.didMoveToWindow',
    'STUIStatusBarStringView.setText:','STUIStatusBarStringView.setAttributedText:'])
  assert.deepEqual(a.labels(),[':07']);assert.equal(a.buttons().length,1)
  a.unrelated();assert.deepEqual(a.calls,['forward'])
})
test('402 pt iPhone 18 Pro, regular island: original clock and font, smooth bell motion and reverse',()=>{
  const a=setup()
  a.tap();a.tick(300);a.tap()
  assert.deepEqual(a.labels(),[':07'])
  assert.equal(a.clock.f.hidden,false);assert.equal(a.bell.f.hidden,false)
  assert.equal(a.clock.f.text,'21:43')
  assert.equal(a.button().f.accessibilityValue,'21:43:07')
  assert.equal(a.display().f.font,a.face)
  assert.equal(a.display().f.adjustsFontSizeToFitWidth,false)
  assert.equal(shift(a.clock),0)
  assert.ok(114+shift(a.bell)>=140 && 114+shift(a.bell)<=142)
  assert.equal(a.bell.animations.get(glide).f.fromValue,-shift(a.bell))
  assert.equal(a.clip().animations.get(glide).f.fromValue,0)
  assert.equal(a.display().animations.get(glide).f.toValue,0)
  assert.equal(a.timers.filter(t=>t.active).length,0)
  assert.ok(a.queued.some(t=>t.delay>0.15 && t.delay<0.25))
  a.tick(2950);assert.deepEqual(a.labels(),[':10'])
  const dx=shift(a.bell)
  a.tap()
  assert.equal(shift(a.bell),0)
  assert.equal(a.bell.animations.get(glide).f.fromValue,dx)
  assert.equal(a.clip().animations.get(glide).f.toValue,0)
  a.tick()
  assert.deepEqual(a.labels(),[]);assert.equal(a.buttons().length,1)
  assert.equal(a.button().f.accessibilityValue,null)
  assert.equal(a.queued.length,1);assert.equal(a.timers.filter(t=>t.active).length,0)
})
test('active island at x=118 preserves 5 pt clearance, including during a live region transition',()=>{
  for (const island of [0,118]) {
    const a=setup({rect:[33,21,45,22],secondary:[84,25,14,14],island,identifier:'focus'})
    assert.deepEqual(a.labels(),[':07'])
    assert.ok(98+shift(a.bell)<=113)
    assert.ok(shift(a.clock)<0 && 33+shift(a.clock)>=9)
    assert.ok(78+shift(a.clock)+a.clip().f.frame[2]<=84+shift(a.bell)-4)
    assert.equal(a.bell.f.hidden,false)
    assert.ok(a.bell.animations.get(move).f.duration<2)
    a.clock.f.frame=[49,21,46,22];a.bell.f.frame=[100,25,14,14]
    a.tick()
    if(!island)assert.equal(shift(a.clock),0)
    else assert.deepEqual(a.labels(),[])
  }
})
test('measured non-standard glyph widths, clip guides and privacy boundaries take priority',()=>{
  const a=setup({secondsWidth:30,guide:123})
  assert.ok(a.clip().f.frame[2]>=30)
  assert.ok(114+shift(a.bell)<=123 && shift(a.clock)<0)
  for(const id of ['location.fill','camera','microphone','privacyIndicator','recording']){
    const b=setup({identifier:id,settings:{hideSilent:true}})
    assert.equal(b.bell.f.hidden,false);assert.equal(shift(b.bell),0)
    assert.ok(shift(b.clock)<0)
    assert.ok(95+shift(b.clock)+b.clip().f.frame[2]<=100)
  }
})
test('tiny cluster or measurement failure leaves everything in place, no scaled or stacked seconds',()=>{
  for(const options of [{rect:[15,22,32,20],secondary:[49,23,17,17]}, {secondsWidth:0}, {guide:108}]){
    const a=setup(options)
    assert.deepEqual(a.labels(),[])
    assert.equal(a.clock.f.hidden,false);assert.equal(a.bell.f.hidden,false)
    assert.equal(shift(a.clock),0);assert.equal(shift(a.bell),0)
    assert.equal(a.button().f.accessibilityValue,null)
  }
})
test('retains the native 12/24 hour text, local separators, digits and an existing date',()=>{
  for(const [text,expected] of [
    ['5:48 PM',' 07 s'],['5.48 p.m.',' 07 s'],['17.48','.07'],['05:48',':07'],
    ['下午5:48',':07'],['٠٥:٤٨ م',' ٠٧ s'],['17:48\nMo. 12.01.',':07']
  ]){
    const a=setup({text})
    assert.deepEqual(a.labels(),[expected]);assert.equal(a.clock.f.text,text)
  }
})
test('Reduce Motion or disabled animation removes transitions in both directions',()=>{
  for(const options of [{reduce:true},{settings:{animate:false}}]){
    const a=setup(options)
    a.tap();a.tick(250);a.tap();assert.deepEqual(a.labels(),[':07']);a.tick(200)
    assert.ok(shift(a.bell)>0);assert.equal(a.bell.animations.has(glide),false)
    assert.equal(a.clip().animations.size,0)
    a.tap();assert.equal(a.bell.animations.size,0);assert.equal(a.clip().f.hidden,true)
  }
})
test('optional bell hiding is reversible and does not change other or system-hidden icons',()=>{
  for(const id of ['bell.slash.fill','Stumm','Silent Mode','Ringer off']){
    const a=setup({identifier:id,settings:{hideSilent:true}})
    assert.equal(a.bell.f.hidden,true,id)
    a.settings.hideSilent=false;a.prefs();assert.equal(a.bell.f.hidden,false)
    a.settings.hideSilent=true;a.prefs();a.tap();a.tick();assert.equal(a.bell.f.hidden,false)
    assert.equal(a.fallbacks.filter(([v])=>v===a.bell).length,1)
  }
  for(const id of ['location.fill','camera','microphone','focus','alarm','']){
    const a=setup({identifier:id,settings:{hideSilent:true}})
    assert.equal(a.bell.f.hidden,false);a.switched(false);assert.equal(a.bell.f.hidden,false)
  }
  const hidden=setup({bellHidden:true,settings:{hideSilent:true}})
  hidden.switched(false);assert.equal(hidden.bell.f.hidden,true)
})
test('ignores prominent, centered or hidden clocks, carrier, duration and non-clock labels',()=>{
  for(const options of [
    {clockHidden:true},{rect:[171,22,47,19]},
    {ancestor:'CSProminentTimeView'},{ancestor:'SBFLockScreenDateView'},{text:'5G'},{text:'1.25 MB/s'},
    {text:'17:99'},{text:'00:05:22'},{text:'24:01'},{rect:[30,124,44,20]},
    {ancestor:'SBNotificationCenterView',rect:[30,120,180,80]},
    {ancestor:'SBControlCenterView'},{ancestor:'SBUIPasscodeView'},{ancestor:'CSAlwaysOnView'}
  ]) assert.equal(setup(options).buttons().length,0,JSON.stringify(options))
  for (const ancestor of ['CSCoverSheetView','SBLockScreenView','SBNotificationCenterView']) {
    const a=setup({ancestor})
    a.lock(true);a.tick()
    assert.deepEqual(a.labels(),[':08']);assert.equal(a.button().f.userInteractionEnabled,false)
    a.tap()
    a.lock(false);a.tick();assert.equal(a.buttons().length,1);assert.deepEqual(a.labels(),[':09'])
    assert.equal(a.button().f.userInteractionEnabled,true)
  }
})
test('interrupted exit and disabling clean up targets, offsets and callbacks',()=>{
  const a=setup({settings:{timeout:true,duration:5}})
  a.tick(4900);assert.ok(shift(a.bell)>0)
  a.tap();a.tick(300);assert.equal(shift(a.bell),0)
  a.tap();a.tick();assert.deepEqual(a.labels(),[':13'])
  a.switched(false);a.tick()
  assert.equal(a.queued.length,0);assert.equal(a.timers.filter(t=>t.active).length,0)
  assert.equal(a.buttons().length,0);assert.equal(a.clock.f.hidden,false);assert.equal(a.bell.f.hidden,false)
  assert.equal(a.bell.animations.size,0)
  a.switched(true);a.tick();assert.equal(a.buttons().length,1)
})
test('clock replacement and rotation remeasure one target and restore detached native views',()=>{
  const a=setup({kind:'_UIStatusBarStringView',parentInteractive:false})
  assert.equal(a.button().parent,a.win)
  const replacement=a.replace();a.tick()
  assert.equal(a.clock.f.hidden,false);assert.ok(!replacement.f.hidden)
  assert.equal(a.buttons().length,1)
  a.win.f.frame=[0,0,852,393];replacement.f.frame=[40,8,50,21];a.tick()
  assert.equal(a.buttons().length,1)
  replacement.f.frame=[399,8,50,21];a.tick()
  assert.ok(!replacement.f.hidden);assert.equal(a.buttons().length,0)
  assert.equal(shift(a.bell),0)
  assert.ok(a.fallbacks.some(([,s])=>s==='removeFromSuperview'))
})
test('fractional icon positions and wide digits keep seconds visible after rollover',()=>{
  const a=setup({text:'21:59',rect:[31.5,21,49,22],secondary:[83.1,25,15.7,14],secondsWidth:27.2})
  for(let i=0;i<60;i++){
    const x=31+(i%11)/7,w=48+(i%3)/3,l=83+(i%5)/6,sw=15+0.33*(i%4)
    a.clock.f.frame=[x,21,w,22];a.bell.f.frame=[l,25,sw,14]
    a.clock.f.text='22:'+('0'+i).slice(-2)
    a.tick()
    assert.equal(a.labels().length,1,'minute '+i)
    assert.equal(a.display().f.font,a.face)
    assert(l+sw+shift(a.bell)<=l+sw+x-18+0.001)
    assert(x+shift(a.clock)+w+a.clip().f.frame[2]<=l+shift(a.bell)-1.999)
  }
})
test('failed swipe, drag, cancelled touch and release outside the visible time cannot toggle seconds',()=>{
  const a=setup(), b=a.button()
  assert.equal(b.recognizer.kind,'UITapGestureRecognizer')
  assert.equal(b.recognizer.f.numberOfTouchesRequired,1)
  assert.equal(b.recognizer.f.cancelsTouchesInView,false)
  for(const phase of [0,1,2,4,5]) a.gesture(b,phase)
  a.gesture(b,3,[91,250])
  assert.deepEqual(a.labels(),[':07'])
  a.tap();a.tap();a.tick(350)
  assert.deepEqual(a.labels(),[])
  a.tap();a.tick()
  assert.deepEqual(a.labels(),[':08'])
})
test('overlapping clocks share visibility, attach without an entrance replay and retire independently',()=>{
  const a=setup()
  const b=a.secondBar();b.bar.f.alpha=0.1
  a.flushAttach()
  assert.equal(a.buttons().length,2)
  assert.ok(a.buttons().every(v=>!v.children[0].f.hidden && v.children[0].children[0].f.text===':07'))
  assert.ok(a.buttons().every(v=>v.children[0].animations.size===0))
  const retired=a.button()
  b.bar.f.alpha=1;a.bar.removeFromSuperview();a.tick()
  assert.equal(a.buttons().length,1)
  assert.deepEqual(a.labels(),[':08'])
  a.gesture(retired,3)
  assert.deepEqual(a.labels(),[':08'])
  a.tap();a.tick()
  const c=a.secondBar()
  a.flushAttach()
  assert.ok(a.buttons().every(v=>v.children[0].f.hidden))
  a.tap();a.tick()
  assert.ok(a.buttons().every(v=>!v.children[0].f.hidden))
  c.bar.removeFromSuperview();a.tick()
  assert.equal(a.buttons().length,1)
})
test('a late notification shade clock joins the existing bar before the next second without replaying the entrance',()=>{
  for(const initial of [{text:'--:--'},{text:''},{frame:[0,0,0,0]},{alpha:0}]){
    const a=setup({ancestor:'SBNotificationCenterView'})
    const original=a.button(), timer=a.queued[0], b=a.secondBar()
    Object.assign(b.clock.f,initial)
    a.flushAttach()
    assert.deepEqual(a.buttons(),[original])
    Object.assign(b.clock.f,{text:'21:43',frame:[49,21,46,22],alpha:1})
    a.flushAttach(0.06)
    assert.equal(a.buttons().length,2)
    assert.equal(a.button(),original)
    assert.ok(a.buttons().every(v=>v.f.accessibilityValue==='21:43:07' && !v.children[0].f.hidden && !v.children[0].animations.size))
    a.flushAttach(0.24)
    assert.deepEqual(a.queued,[timer])
  }
})
test('the final layout check accepts a clock that needed both text and a nonzero frame',()=>{
  const a=setup(), b=a.secondBar()
  a.bar.removeFromSuperview()
  Object.assign(b.clock.f,{text:'',frame:[0,0,0,0]})
  a.flushAttach()
  b.clock.f.text='21:44'
  a.flushAttach(0.06)
  assert.equal(a.buttons().length,0)
  b.clock.f.frame=[49,21,46,22]
  a.flushAttach(0.24)
  assert.equal(a.button().f.accessibilityValue,'21:44:07')
  assert.equal(a.clip().animations.size,0)
})
test('rapid attachment events coalesce and only the latest window retries the scan',()=>{
  const a=setup(), timer=a.queued[0], start=a.scans()
  for(let turn=0;turn<4;turn++){
    for(let i=0;i<20;i++) a.notifyMove()
    assert.equal(a.queued.filter(t=>t.delay===0).length,1)
    a.flushAttach()
    assert.equal(a.scans(),start+turn+1)
  }
  a.flushAttach(0.06);assert.equal(a.scans(),start+5)
  a.flushAttach(0.24);assert.equal(a.scans(),start+6)
  assert.deepEqual(a.queued,[timer])
})
test('delayed checks honor a manual choice and do not resurrect an old host after switching off and on',()=>{
  const a=setup()
  a.tap();a.tick(300)
  const b=a.secondBar()
  b.clock.f.text=''
  a.flushAttach()
  b.clock.f.text='21:43'
  a.flushAttach(0.06);a.flushAttach(0.24)
  assert.equal(a.buttons().length,2)
  assert.ok(a.buttons().every(v=>v.children[0].f.hidden))
  a.notifyMove()
  a.switched(false)
  const before=a.scans()
  a.flushAttach(0.06)
  assert.equal(a.scans(),before);assert.equal(a.buttons().length,0)
  a.switched(true)
  assert.equal(a.scans(),before+1)
  a.notifyMove()
  a.flushAttach();a.flushAttach(0.06);a.flushAttach(0.24)
  assert.equal(a.scans(),before+4)
  assert.equal(a.buttons().length,2)
})
test('no room, temporarily missing text or measured width, and controller replacement never reset a choice',()=>{
  const a=setup()
  a.setWidth(0);a.tick()
  assert.deepEqual(a.labels(),[':08'])
  a.setWidth(26);a.tick()
  assert.deepEqual(a.labels(),[':09'])
  a.clock.f.text='';a.tick();assert.equal(a.buttons().length,0)
  a.clock.f.text='21:44';a.tick()
  assert.deepEqual(a.labels(),[':11'])
  a.clock.f.frame=[15,22,32,20];a.bell.f.frame=[49,23,17,17];a.tick()
  assert.deepEqual(a.labels(),[])
  a.clock.f.frame=[49,21,46,22];a.bell.f.frame=[100,25,14,14];a.tick()
  assert.deepEqual(a.labels(),[':13'])
  assert.equal(a.clip().animations.size,0)
  a.tap();a.tick();a.lock(true);a.tick();a.lock(false);a.tick()
  assert.deepEqual(a.labels(),[])
  a.switched(true);a.prefs();a.tick();assert.deepEqual(a.labels(),[])
  a.switched(false);a.switched(true);assert.deepEqual(a.labels(),[':17'])
})
test('legacy timeout preferences no longer apply, even after explicitly enabling seconds',()=>{
  assert.equal(meta.prefs.some(p=>p.key==='timeout' || p.key==='duration'),false)
  const a=setup({settings:{timeout:true,duration:5}})
  a.tick(10000);assert.deepEqual(a.labels(),[':17'])
  a.tap();a.tick(350);a.tap()
  a.tick(3000);a.replace();a.prefs();a.tick(2000)
  assert.deepEqual(a.labels(),[':22'])
  a.tick(180000);assert.deepEqual(a.labels(),[':22'])
})

const at=(hh,mm,ss,ms=0)=>new Date(2026,0,12,hh,mm,ss,ms).getTime()
const prominentText=a=>a.badge()?.children.find(v=>v.kind==='UILabel')?.f.text
test('native minute and seconds change together on early and late UIKit updates',()=>{
  for (const key of ['setText:','setAttributedText:']) {
    for (const delay of [-120,0,15,120,390,780]) {
      const a=setup({text:'21:59',start:at(21,59,58,900)})
      const dx=shift(a.bell), b=a.button()
      a.advance(1100+delay)
      assert.equal(a.button().f.accessibilityValue,'21:59:59')
      assert.deepEqual(a.labels(),[':59'])
      a.change(a.clock,'22:00',key)
      assert.equal(a.button(),b)
      assert.equal(a.button().f.accessibilityValue,'22:00:00')
      assert.deepEqual(a.labels(),[':00'])
      assert.equal(shift(a.bell),dx)
      assert.equal(a.clip().animations.size,0)
      a.advance(1010-delay)
      assert.equal(a.button().f.accessibilityValue,'22:00:01')
      assert.equal(a.queued.length,1)
    }
  }
})
test('minute rollover works for localized numerals, 12 h, midnight and the measurement fallback',()=>{
  for (const [before,after,oldSec,newSec] of [
    ['11:59 PM','12:00 AM',' 59 s',' 00 s'],['23:59','00:00',':59',':00'],
    ['٢٣:٥٩','٠٠:٠٠',':٥٩',':٠٠'],['23.59','00.00','.59','.00']
  ]) {
    const a=setup({start:at(23,59,59,800),text:before})
    a.setWidth(0)
    a.advance(300)
    assert.deepEqual(a.labels(),[oldSec])
    a.change(a.clock,after)
    assert.deepEqual(a.labels(),[newSec])
    a.setWidth(26)
    a.advance(200)
    assert.deepEqual(a.labels(),[newSec])
  }
})
test('if UIKit setters are unavailable, retry the same label without rescanning or leaving timers',()=>{
  const a=setup({start:at(21,43,59,900),events:false})
  a.advance(210)
  const scans=a.scans()
  assert.deepEqual(a.labels(),[':59'])
  a.clock.f.text='21:44'
  a.advance(40)
  assert.deepEqual(a.labels(),[':00'])
  assert.equal(a.scans(),scans)
  assert.equal(a.queued.length,1)
  a.jump(at(21,45,0,10))
  assert.equal(a.queued.length,3)
  a.switched(false)
  a.advance(2000)
  assert.equal(a.queued.length,0)
  assert.equal(a.buttons().length,0)
})
test('coexisting bars adopt the same minute independently and skip stale probes after time jumps',()=>{
  const a=setup({start:at(21,43,59,950)})
  const b=a.secondBar()
  a.advance(100)
  a.change(b.clock,'21:44')
  assert.deepEqual(a.buttons().map(v=>v.f.accessibilityValue),['21:43:59','21:44:00'])
  a.change(a.clock,'21:44')
  a.advance(300)
  assert.deepEqual(a.buttons().map(v=>v.f.accessibilityValue),['21:44:00','21:44:00'])
  a.clock.f.text='08:22'
  a.jump(at(8,22,32))
  assert.equal(a.button().f.accessibilityValue,'08:22:32')
  a.clock.f.text='23:31'
  a.jump(at(23,31,9))
  assert.equal(a.button().f.accessibilityValue,'23:31:09')
})

test('stretched 402 pt glass clock stays native, with one noninteractive seconds field underneath',()=>{
  const a=setup({prominent:{text:'20:17'},lock:true,start:at(20,17,8,90)})
  const root=a.badge(), [glass,digits]=root.children
  assert.deepEqual([...root.f.frame],[304,419,66,42])
  assert.equal(glass.kind,'UIVisualEffectView')
  assert.equal(glass.f.effect.style,0)
  assert.equal(digits.f.font.mono,true)
  assert.equal(digits.f.font.n,26)
  assert.equal(digits.f.text,':08')
  assert.ok([root,glass,digits].every(v=>v.f.userInteractionEnabled===false && v.f.isAccessibilityElement===false))
  assert.equal(a.big.f.text,'20:17')
  assert.equal(a.big.f.hidden,undefined)
  assert.equal(a.big.children.length,0)
  assert.equal(a.fallbacks.filter(([v])=>v===root).length,2)
  a.advance(2000)
  assert.equal(prominentText(a),':10')
  assert.equal(a.badge(),root)
  a.switched(false)
  assert.equal(a.badge(),undefined)
  assert.equal(a.big.parent,a.host)
  a.switched(true)
  assert.equal(a.badge(),root)
})
test('clock positioning, sizes, glass fallback and independent lock switch',()=>{
  for (const [align,x] of [['Rechts',284],['Mitte',158],['Links',32],[1,158],[2,32]]) {
    const a=setup({lock:true,prominent:{fallback:true,noGlass:true},settings:{lockAlign:align,lockSize:55}})
    const root=a.badge()
    assert.deepEqual([...root.f.frame],[x,419,86,56])
    assert.equal(root.children.length,1)
    assert.equal(root.f.backgroundColor[3],0.4)
    a.settings.lockGlass=false;a.settings.lockSize=16;a.prefs()
    assert.equal(root.f.backgroundColor,null)
    assert.deepEqual([...root.f.frame].slice(2),[40,26])
    a.settings.lockSeconds=false;a.prefs()
    assert.equal(a.badge(),undefined)
    assert.deepEqual(a.labels(),[':07'])
    a.settings.lockSeconds=true;a.prefs()
    assert.equal(a.badge(),root)
  }
})
test('live resize, a widget, clipping and off-center older date hosts',()=>{
  const a=setup({lock:true,prominent:{legacy:true,host:[10,60,382,430],rect:[46,120,310,120]}})
  assert.deepEqual([...a.badge().f.frame],[280,186,66,42])
  const widget=a.ui('ComplicationView',{frame:[280,245,88,68]})
  a.host.addSubview_(widget)
  a.advance(1000)
  assert.deepEqual([...a.badge().f.frame],[158,186,66,42])
  widget.f.frame=[20,245,360,68];a.advance(1000)
  assert.equal(a.badge(),undefined)
  a.big.f.frame=[46,120,310,278];a.advance(1000)
  assert.deepEqual([...a.badge().f.frame],[280,344,66,42])
  a.host.f.clips=true;a.host.f.frame=[10,60,382,340];a.advance(1000)
  assert.equal(a.badge(),undefined)
})
test('hidden, edited, asleep, passcode and landscape clocks do not acquire a badge',()=>{
  const a=setup({prominent:{},lock:true})
  for(const key of ['editing','transitioning','passcode','alwaysOn','awake']) {
    a.state[key]=key!=='awake';a.advance(1000)
    assert.equal(a.badge(),undefined,key)
    a.state[key]=key==='awake';a.advance(1000)
    assert.ok(a.badge())
  }
  a.lock(false);a.advance(1000);assert.equal(a.badge(),undefined)
  a.tap();a.advance(300)
  a.state.cover=true;a.advance(1000)
  assert.ok(a.badge());assert.deepEqual(a.labels(),[])
  a.big.f.hidden=true;a.advance(1000)
  assert.equal(a.badge(),undefined)
  a.big.f.hidden=false;a.win.f.frame=[0,0,874,402];a.advance(1000)
  assert.equal(a.badge(),undefined)
})
test('prominent time updates on native date, text label and clock-only fallback',()=>{
  const a=setup({prominent:{text:'20:17'},start:at(20,17,59,900),lock:true})
  a.advance(155)
  assert.equal(prominentText(a),':59')
  a.change(a.big,'20:18','setDate:')
  assert.equal(prominentText(a),':00')
  a.big.f.text=null
  a.big.f.textLabel=a.ui('UILabel',{text:'٢٠:١٨'})
  a.advance(1000)
  assert.equal(prominentText(a),':٠١')
  a.big.f.textLabel=null
  a.advance(1000)
  assert.equal(prominentText(a),':02')
  a.big.removeFromSuperview();a.advance(1000)
  assert.equal(a.badge(),undefined)
})

test('a late native displayDate never pairs a previous minute with :01, even after the fast probes stop',()=>{
  const a=setup({prominent:{},start:at(21,43,59,900),lock:true})
  const date=t=>({respondsToSelector_:s=>s==='timeIntervalSince1970',call:()=>t/1000})
  a.host.f.displayDate=date(at(21,43,0))
  a.advance(1150)
  assert.equal(a.button().f.accessibilityValue,'21:43:59')
  assert.equal(prominentText(a),':59')
  a.change(a.clock,'21:44')
  a.host.f.displayDate=date(at(21,44,0))
  a.change(a.host,null,'setDisplayDate:')
  assert.equal(a.button().f.accessibilityValue,'21:44:01')
  assert.equal(prominentText(a),':01')
  a.advance(1000)
  assert.equal(a.queued.length,1)
  assert.equal(prominentText(a),':02')
})
test('placeholder text clears a stale spoken value and reattaches to the restored clock',()=>{
  const a=setup()
  a.change(a.clock,'--:--')
  assert.equal(a.button().f.accessibilityValue,null)
  a.advance(25)
  assert.equal(a.buttons().length,0)
  a.change(a.clock,'21:43')
  a.advance(55)
  assert.equal(a.button().f.accessibilityValue,'21:43:07')
})
