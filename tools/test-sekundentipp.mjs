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
   secondary=[100,25,14,14],clockHidden=false,bellHidden=false,parentInteractive=true,reduce=false,secondsWidth=26,fontSize=17,island=0,guide=0}={}) {
  let prefs,switched,hook,locked=lock,scans=0
  let now=new Date(2026,0,12,17,48,7,500).getTime()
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
      ...native({classForCoder:native({description:k}),font:face,
        lineHeight:fontSize+4,layoutGuides:k===ancestor?guides:[],
        'removeAnimationForKey:':key=>obj.animations.delete(key),
        safeAreaInsets:[59,0,34,0],intrinsicContentSize:()=>obj.intrinsicContentSize(),
        accessibilityIdentifier:()=>f.id,accessibilityLabel:()=>f.accessibilityLabel,
        'setHidden:':x=>obj.setHidden_(x)}),
      initWithFrame_:r=>{f.frame=r;return obj},initWithActivityIndicatorStyle_:()=>obj,
      addSubview_(v){v.removeFromSuperview();children.push(v);v.parent=obj},superview:()=>obj.parent,
      subviews:()=>children.slice(),removeFromSuperview(){if(obj.parent)obj.parent.children.splice(obj.parent.children.indexOf(obj),1);obj.parent=null},
      addTarget_action_forControlEvents_(v,a,e){assert.equal(e,64);obj.target=v},
      isEqual_:v=>v===obj,tag:()=>f.tag,
      bounds:()=>[0,0,...f.frame.slice(2)],window:()=>obj===win?obj:obj.parent?.window(),
      isHidden:()=>!!f.hidden,alpha:()=>f.alpha??1,isUserInteractionEnabled:()=>f.interactive,
      textColor:()=>ink,text:()=>f.text,convertRect_toView_:r=>obj===win||obj===bar?r:f.frame
    },{get(t,key){if(typeof key==='string' && /^set[A-Z][a-zA-Z]*_$/.test(key))return value=>{
      if(k===kind && ['setText_','setHidden_','setFont_','setFrame_','setTransform_'].includes(key))assert.fail('native clock must stay intact')
      if(k==='STUIStatusBarImageView' && ['setFrame_','setTransform_'].includes(key))assert.fail('do not move model frames')
      f[key[3].toLowerCase()+key.slice(4,-1)]=value
    };return t[key]}})
    return obj
  }
  const win=ui('UIWindow'), bar=ui(ancestor,{interactive:parentInteractive})
  const clock=ui(kind,{text,frame:rect,hidden:clockHidden,interactive:false})
  const bell=ui('STUIStatusBarImageView',{frame:secondary,id:identifier,hidden:bellHidden})
  win.addSubview_(bar);bar.addSubview_(clock);bar.addSubview_(bell);clocks.push(clock)
  if(island)bar.addSubview_(ui('DynamicIslandView',{frame:[island,12,402-island*2,36]}))
  const cls=k=>{
    if(k==='AXSettings')return native({sharedInstance:native({reduceMotionEnabled:reduce})})
    if(k==='CABasicAnimation')return {animationWithKeyPath_:path=>ui('CABasicAnimation',{path})}
    if(k==='SBLockScreenManager')return native({sharedInstance:native({isUILocked:()=>locked})})
    if(k==='UIFont')return {monospacedDigitSystemFontOfSize_weight_:(n,w)=>({n,w,mono:true}),systemFontOfSize_weight_:n=>({n})}
    if((k==='STUIStatusBarStringView'||k==='_UIStatusBarStringView') && k!==kind)return null
    return {alloc:()=>ui(k)}
  }
  script.runInNewContext({
    cls,device:{model:'iPhone 18 Pro',scale:3},Date:class extends Date {static now(){return now}},
    views:k=>{scans++;return clocks.filter(c=>c.kind===k && c.window())},
    hook:(k,s,fn)=>{registered.push(k+'.'+s);hook=fn;return true},
    after:(delay,fn)=>queued.push({fn,delay}),every:(delay,fn)=>{
      const timer={delay,fn,active:true};timers.push(timer);return ()=>{timer.active=false}
    },
    whenGone:(v,s,val)=>fallbacks.push([v,s,val]),
    onPrefs:fn=>prefs=fn,onSwitch:fn=>switched=fn,pref:k=>settings[k],
  })
  const walk=v=>[v,...v.children.flatMap(walk)],buttons=()=>walk(win).filter(v=>v.kind==='UIButton')
  const button=()=>buttons()[0],clip=()=>button()?.children[0],display=()=>clip()?.children[0]
  const labels=()=>!clip() || clip().f.hidden || clip().f.alpha===0 ? []:[display().f.text]
  function tap(){const b=button();assert.ok(b);hook(b.target,()=>calls.push('forward'))}
  function tick(ms=1000){
    now+=ms
    const queue=queued.splice(0)
    for(const t of timers.slice())if(t.active)t.fn()
    for(const t of queue)t.fn()
  }
  return {win,bar,bell,clock,button,buttons,face,clip,display,tap,tick,labels,switched,prefs,settings,registered,
    timers,queued,fallbacks,calls,scans:()=>scans,lock:v=>{locked=v},ui,
    unrelated:()=>hook(ui('UIRefreshControl',{tag:17388043}),()=>calls.push('forward')),
    replace:()=>{clock.removeFromSuperview();const replacement=ui(kind,{text:'21:43',frame:[49,21,46,22]});bar.addSubview_(replacement);clocks.push(replacement);return replacement}}
}

test('Seconds stays in SpringBoard under its independent id and uses an independent receiver',()=>{
  assert.equal(meta.id,'io.github.mattisklein.seconds.bar');assert.equal(meta.version,'0.2.2')
  assert.equal(meta.name,'Seconds');assert.equal(meta.app,undefined)
  assert.equal(meta.prefs.find(v=>v.key==='hideSilent').default,false)
  const a=setup()
  assert.deepEqual(a.registered,['UIRefreshControl.endRefreshing'])
  assert.deepEqual(a.labels(),[]);assert.equal(a.buttons().length,1)
  a.unrelated();assert.deepEqual(a.calls,['forward'])
})
test('402 pt iPhone 18 Pro, regular island: original clock and font, smooth bell motion and reverse',()=>{
  const a=setup()
  a.tap()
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
  assert.ok(a.queued[0].delay>=0.5 && a.queued[0].delay<0.6)
  a.tick(3250);assert.deepEqual(a.labels(),[':10'])
  const dx=shift(a.bell)
  a.tap()
  assert.equal(shift(a.bell),0)
  assert.equal(a.bell.animations.get(glide).f.fromValue,dx)
  assert.equal(a.clip().animations.get(glide).f.toValue,0)
  a.tick()
  assert.deepEqual(a.labels(),[]);assert.equal(a.buttons().length,1)
  assert.equal(a.button().f.accessibilityValue,null)
  assert.equal(a.queued.length,0);assert.equal(a.timers.filter(t=>t.active).length,1)
})
test('active island at x=118 preserves 5 pt clearance, including during a live region transition',()=>{
  for (const island of [0,118]) {
    const a=setup({rect:[33,21,45,22],secondary:[84,25,14,14],island,identifier:'focus'})
    a.tap()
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
  a.tap()
  assert.ok(a.clip().f.frame[2]>=30)
  assert.ok(114+shift(a.bell)<=123 && shift(a.clock)<0)
  for(const id of ['location.fill','camera','microphone','privacyIndicator','recording']){
    const b=setup({identifier:id,settings:{hideSilent:true}})
    b.tap()
    assert.equal(b.bell.f.hidden,false);assert.equal(shift(b.bell),0)
    assert.ok(shift(b.clock)<0)
    assert.ok(95+shift(b.clock)+b.clip().f.frame[2]<=100)
  }
})
test('tiny cluster or measurement failure leaves everything in place, no scaled or stacked seconds',()=>{
  for(const options of [{rect:[15,22,32,20],secondary:[49,23,17,17]}, {secondsWidth:0}, {guide:108}]){
    const a=setup(options)
    a.tap();assert.deepEqual(a.labels(),[])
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
    a.tap();assert.deepEqual(a.labels(),[expected]);assert.equal(a.clock.f.text,text)
  }
})
test('Reduce Motion or disabled animation removes transitions in both directions',()=>{
  for(const options of [{reduce:true},{settings:{animate:false}}]){
    const a=setup(options)
    a.tap();assert.deepEqual(a.labels(),[':07'])
    assert.ok(shift(a.bell)>0);assert.equal(a.bell.animations.has(glide),false)
    assert.equal(a.clip().animations.size,0)
    a.tap();assert.equal(a.bell.animations.size,0);assert.equal(a.clip().f.hidden,true)
  }
})
test('optional bell hiding is reversible and does not change other or system-hidden icons',()=>{
  for(const id of ['bell.slash.fill','Stumm','Silent Mode','Ringer off']){
    const a=setup({identifier:id,settings:{hideSilent:true}})
    a.tap();assert.equal(a.bell.f.hidden,true,id)
    a.settings.hideSilent=false;a.prefs();assert.equal(a.bell.f.hidden,false)
    a.settings.hideSilent=true;a.prefs();a.tap();a.tick();assert.equal(a.bell.f.hidden,false)
    assert.equal(a.fallbacks.filter(([v])=>v===a.bell).length,1)
  }
  for(const id of ['location.fill','camera','microphone','focus','alarm','']){
    const a=setup({identifier:id,settings:{hideSilent:true}})
    a.tap();assert.equal(a.bell.f.hidden,false);a.switched(false);assert.equal(a.bell.f.hidden,false)
  }
  const hidden=setup({bellHidden:true,settings:{hideSilent:true}})
  hidden.tap();hidden.switched(false);assert.equal(hidden.bell.f.hidden,true)
})
test('ignores lock, centered or hidden clocks, carrier, duration and non-clock labels',()=>{
  for(const options of [
    {lock:true},{lock:null},{clockHidden:true},{rect:[171,22,47,19]},
    {ancestor:'CSCoverSheetView'},{ancestor:'SBLockScreenView'},{text:'5G'},{text:'1.25 MB/s'},
    {text:'17:99'},{text:'00:05:22'},{text:'24:01'},{rect:[30,124,44,20]}
  ]) assert.equal(setup(options).buttons().length,0,JSON.stringify(options))
  const a=setup({settings:{hideSilent:true}})
  a.tap();a.lock(true);a.tick()
  assert.equal(a.buttons().length,0);assert.equal(a.clock.f.hidden,false);assert.equal(a.bell.f.hidden,false)
  a.lock(false);a.tick();assert.equal(a.buttons().length,1);assert.deepEqual(a.labels(),[])
})
test('timeout, interrupted exit and disabling clean up targets, offsets and callbacks',()=>{
  const a=setup({settings:{timeout:true,duration:5}})
  a.tap();a.tick(4900);assert.ok(shift(a.bell)>0)
  a.tick(100);assert.equal(shift(a.bell),0)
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
  a.tap();const replacement=a.replace();a.tick()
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
  a.tap()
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
