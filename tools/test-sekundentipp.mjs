import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Script } from 'node:vm'
import { readFileSync } from 'node:fs'

const read = f=>readFileSync(new URL('../tweaks/Sekundentipp/'+f,import.meta.url),'utf8')
const script = new Script(read('tweak.js'),{filename:'Sekundentipp/tweak.js'})
const meta=JSON.parse(read('package.json'))

function setup({text='17:48',identifier='bell.slash.fill',kind='STUIStatusBarStringView',settings={},
   rect=[29,24,44,21],bounds=[0,0,393,852],lock=false,ancestor='STUIStatusBarForegroundView',
   secondary=[76,26,15,17],clockHidden=false,bellHidden=false,parentInteractive=true}={}) {
  let prefs,switched,hook,locked=lock,scans=0
  let now=new Date(2026,0,12,17,48,7,500).getTime()
  const queued=[],timers=[],calls=[],fallbacks=[],registered=[],clocks=[]
  const ink={name:'white'}
  function native(fields) {
    return {respondsToSelector_:s=>s in fields,call:(s,...args)=>typeof fields[s]==='function'?fields[s](...args):fields[s]}
  }
  function ui(k,props={}) {
    const f={frame:bounds,interactive:true,...props}, children=[]
    const obj=new Proxy({
      kind:k,f,children,
      ...native({classForCoder:native({description:k}),font:native({pointSize:16}),
        accessibilityIdentifier:()=>f.id,accessibilityLabel:()=>f.accessibilityLabel,
        'setHidden:':x=>obj.setHidden_(x)}),
      initWithFrame_:r=>{f.frame=r;return obj},initWithActivityIndicatorStyle_:()=>obj,
      addSubview_(v){v.removeFromSuperview();children.push(v);v.parent=obj},superview:()=>obj.parent,
      subviews:()=>children.slice(),removeFromSuperview(){if(obj.parent)obj.parent.children.splice(obj.parent.children.indexOf(obj),1);obj.parent=null},
      addTarget_action_forControlEvents_(v,a,e){assert.equal(e,64);obj.target=v},
      isEqual_:v=>v===obj,tag:()=>f.tag,
      bounds:()=>[0,0,...f.frame.slice(2)],window:()=>obj===win?obj:obj.parent?.window(),
      isHidden:()=>!!f.hidden,alpha:()=>f.alpha??1,isUserInteractionEnabled:()=>f.interactive,
      textColor:()=>ink,text:()=>f.text,convertRect_toView_:r=>obj===win?r:f.frame
    },{get(t,key){if(typeof key==='string' && /^set[A-Z][a-zA-Z]*_$/.test(key))return value=>{
      if(k===kind && key==='setText_')assert.fail('native text must stay intact')
      f[key[3].toLowerCase()+key.slice(4,-1)]=value
    };return t[key]}})
    return obj
  }
  const win=ui('UIWindow'), bar=ui(ancestor,{interactive:parentInteractive})
  const clock=ui(kind,{text,frame:rect,hidden:clockHidden,interactive:false})
  const bell=ui('STUIStatusBarImageView',{frame:secondary,id:identifier,hidden:bellHidden})
  win.addSubview_(bar);bar.addSubview_(clock);bar.addSubview_(bell);clocks.push(clock)
  const cls=k=>{
    if(k==='SBLockScreenManager')return native({sharedInstance:native({isUILocked:()=>locked})})
    if(k==='UIFont')return {monospacedDigitSystemFontOfSize_weight_:(n,w)=>({n,w,mono:true}),systemFontOfSize_weight_:n=>({n})}
    if((k==='STUIStatusBarStringView'||k==='_UIStatusBarStringView') && k!==kind)return null
    return {alloc:()=>ui(k)}
  }
  script.runInNewContext({
    cls,Date:class extends Date {static now(){return now}},
    views:k=>{scans++;return clocks.filter(c=>c.kind===k && c.window())},
    hook:(k,s,fn)=>{registered.push(k+'.'+s);hook=fn;return true},
    after:(delay,fn)=>queued.push({fn,delay}),every:(delay,fn)=>{
      const timer={delay,fn,active:true};timers.push(timer);return ()=>{timer.active=false}
    },
    whenGone:(v,s,val)=>fallbacks.push([v,s,val]),
    onPrefs:fn=>prefs=fn,onSwitch:fn=>switched=fn,pref:k=>settings[k],
  })
  const walk=v=>[v,...v.children.flatMap(walk)],buttons=()=>walk(win).filter(v=>v.kind==='UIButton')
  const button=()=>buttons()[0],labels=()=>button()?.children.filter(v=>!v.f.hidden).map(v=>v.f.text)||[]
  function tap(){const b=button();assert.ok(b);hook(b.target,()=>calls.push('forward'))}
  function tick(ms=1000){
    now+=ms
    const queue=queued.splice(0)
    for(const t of timers.slice())if(t.active)t.fn()
    for(const t of queue)t.fn()
  }
  return {win,bar,bell,clock,button,buttons,tap,tick,labels,switched,prefs,settings,registered,
    timers,queued,fallbacks,calls,scans:()=>scans,lock:v=>{locked=v},ui,
    unrelated:()=>hook(ui('UIActivityIndicatorView',{tag:17388041}),()=>calls.push('forward')),
    replace:()=>{clock.removeFromSuperview();const replacement=ui(kind,{text:'17:48',frame:[40,13,44,22]});bar.addSubview_(replacement);clocks.push(replacement);return replacement}}
}

test('SpringBoard-only, default controls, separate action and clock-only target',()=>{
  assert.equal(meta.id,'io.github.mattisklein.sekundentipp');assert.equal(meta.version,'0.1.0')
  assert.equal(meta.app,undefined)
  assert.equal(meta.prefs.find(v=>v.key==='hideSilent').default,false)
  const a=setup()
  assert.deepEqual(a.registered,['UIActivityIndicatorView.stopAnimating'])
  assert.deepEqual(a.labels(),[]);assert.equal(a.buttons().length,1)
  a.unrelated();assert.deepEqual(a.calls,['forward'])
  a.tap();assert.deepEqual(a.labels(),['17:48:07'])
  assert.equal(a.clock.f.hidden,true);assert.equal(a.bell.f.hidden,false)
  assert.equal(a.button().f.accessibilityValue,'17:48:07')
  assert.equal(a.button().children[0].f.font.mono,true)
  const [x,y,w,h]=a.button().f.frame
  assert.ok(x>=0 && x+w<=a.bell.f.frame[0] && y>=0 && h>=40)
  assert.equal(a.timers.filter(t=>t.active).length,0)
  assert.ok(a.queued[0].delay>=0.5 && a.queued[0].delay<0.6)
  a.tick(3250);assert.deepEqual(a.labels(),['17:48:10'])
  a.tap();a.tick()
  assert.equal(a.clock.f.hidden,false);assert.equal(a.bell.f.hidden,false)
  assert.deepEqual(a.labels(),[]);assert.equal(a.buttons().length,1)
  assert.equal(a.button().f.accessibilityValue,null)
  assert.equal(a.queued.length,0);assert.equal(a.timers.filter(t=>t.active).length,1)
})
test('keeps 12/24 hour style, local separators, digits and an existing date line',()=>{
  for(const [text,expected] of [
    ['5:48 PM',['5:48:07 PM']],['5.48 p.m.',['5.48.07 p.m.']],
    ['17.48',['17.48.07']],['05:48',['05:48:07']],
    ['下午5:48',['下午5:48:07']],['٠٥:٤٨ م',['٠٥:٤٨:٠٧ م']],
    ['17:48\nMo. 12.01.',['17:48:07','Mo. 12.01.']]
  ]){
    const a=setup({text,rect:[26,24,71,22],secondary:[101,25,16,16]})
    a.tap();assert.deepEqual(a.labels(),expected);a.tap();assert.equal(a.clock.f.text,text)
  }
})
test('optional bell hiding is reversible and never touches unidentified, sensitive or previously hidden symbols',()=>{
  for(const id of ['bell.slash.fill','Stumm','Silent Mode','Ringer off']){
    const a=setup({identifier:id,settings:{hideSilent:true}})
    a.tap();assert.equal(a.bell.f.hidden,true,id)
    a.settings.hideSilent=false;a.prefs();assert.equal(a.bell.f.hidden,false)
    a.settings.hideSilent=true;a.prefs();a.tap();assert.equal(a.bell.f.hidden,false)
    assert.equal(a.fallbacks.filter(([v])=>v===a.bell).length,1)
  }
  for(const id of ['location.fill','camera','microphone','focus','alarm','']){
    const a=setup({identifier:id,settings:{hideSilent:true}})
    a.tap();assert.equal(a.bell.f.hidden,false);a.switched(false);assert.equal(a.bell.f.hidden,false)
  }
  const hidden=setup({bellHidden:true,settings:{hideSilent:true}})
  hidden.tap();hidden.switched(false);assert.equal(hidden.bell.f.hidden,true)
})
test('very narrow cluster stacks the seconds while retaining the whole spoken time and side symbol',()=>{
  const a=setup({rect:[15,22,32,20],secondary:[49,23,17,17]})
  a.tap();assert.deepEqual(a.labels(),['17:48','07 s'])
  assert.equal(a.button().f.accessibilityValue,'17:48:07')
  assert.equal(a.bell.f.hidden,false)
  const [x,,w]=a.button().f.frame
  assert.ok(x+w<49)
  a.tap();assert.equal(a.button().f.accessibilityValue,null)
})
test('minute rollover and date refresh preserve localized punctuation and use the actual wall time',()=>{
  const a=setup({text:'17.48\nMo. 12.01.'})
  a.tap();a.tick(52500)
  assert.deepEqual(a.labels(),['17.49.00','Mo. 12.01.'])
  a.clock.f.text='17.49\nDi. 13.01.';a.tick(200)
  assert.equal(a.button().f.accessibilityValue,'17.49.00, Di. 13.01.')
})
test('filter ignores lock, centered or hidden clocks, carrier, duration and non-clock labels',()=>{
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
test('timeout stops aligned callbacks, restores clock and does not leave polling after switch off',()=>{
  const a=setup({settings:{timeout:true,duration:5,hideSilent:true}})
  a.tap();a.tick(4900);assert.equal(a.clock.f.hidden,true)
  a.tick(100);assert.equal(a.clock.f.hidden,false);assert.equal(a.bell.f.hidden,false)
  a.tap();a.switched(false);a.tick()
  assert.equal(a.queued.length,0);assert.equal(a.timers.filter(t=>t.active).length,0)
  assert.equal(a.buttons().length,0);assert.equal(a.clock.f.hidden,false);assert.equal(a.bell.f.hidden,false)
  a.switched(true);a.tick();assert.equal(a.buttons().length,1)
})
test('clock replacement and rotation remeasure one target and restore detached native views',()=>{
  const a=setup({kind:'_UIStatusBarStringView',parentInteractive:false})
  assert.equal(a.button().parent,a.win)
  a.tap();const replacement=a.replace();a.tick()
  assert.equal(a.clock.f.hidden,false);assert.equal(replacement.f.hidden,true)
  assert.equal(a.buttons().length,1)
  a.win.f.frame=[0,0,852,393];replacement.f.frame=[40,8,50,21];a.tick()
  assert.equal(a.buttons().length,1)
  replacement.f.frame=[399,8,50,21];a.tick()
  assert.equal(replacement.f.hidden,false);assert.equal(a.buttons().length,0)
  assert.ok(a.fallbacks.some(([v,s,n])=>v===replacement && s==='setHidden:' && n===0))
  assert.ok(a.fallbacks.some(([,s])=>s==='removeFromSuperview'))
})
