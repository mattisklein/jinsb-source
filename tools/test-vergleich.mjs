import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Script } from 'node:vm'
import { readFileSync } from 'node:fs'

const file = name => readFileSync(new URL('../tweaks/Vergleich/' + name, import.meta.url), 'utf8')
const metadata = JSON.parse(file('package.json'))
const script = new Script(file('tweak.js'), { filename: 'Vergleich/tweak.js' })

// Only visible in-memory UIKit fixtures. The model exposes no media library.
function prepare(bundle = 'com.apple.mobileslideshow') {
  const timers = [], errors = [], registered = []
  let tick, toggle, hook, state = 0, opened = 0, activeWindow = true, pasted = 0, offered = null
  const image = (name,w=1800,h=2400) => ({name,size:()=>[w,h],isEqual_:other=>other.name===name})
  const color = {colorWithAlphaComponent_:()=>color, isEqual_:c=>c===color}
  function ui(kind) {
    const f = {frame:[0,0,390,844],alpha:1}, children=[], gestures=[]
    const obj = new Proxy({
      kind, f, children, gestures,
      initWithFrame_(frame){f.frame=frame;return obj},
      initWithTarget_action_(target,a){obj.target=target;obj.action=a;return obj},
      addTarget_action_forControlEvents_(target,a,event){assert.equal(event,64);obj.target=target;obj.action=a},
      layer:()=>obj,
      addSubview_(v){children.push(v);v.parent=obj},
      addGestureRecognizer_(g){gestures.push(g)},
      superview:()=>obj.parent,
      removeFromSuperview(){if(obj.parent)obj.parent.children.splice(obj.parent.children.indexOf(obj),1);obj.parent=null},
      subviews:()=>children.slice(),bounds:()=>[0,0,...f.frame.slice(2)],tag:()=>f.tag,
      safeAreaInsets:()=>f.insets||[50,0,34,0], windowLevel:()=>0,
      alpha:()=>f.alpha,isHidden:()=>f.hidden||false,backgroundColor:()=>f.backgroundColor||null,
      convertRect_toView_:()=>f.frame,isKindOfClass_:c=>c.kind===kind,
      image:()=>{opened++;return f.image}, isEqual_:v=>v===obj,
      state:()=>f.state,translationInView_:()=>f.delta,scale:()=>f.scale,locationInView_:()=>f.point
    },{get(t,k){
      if(typeof k==='string' && /^set[A-Z].*_$/.test(k))return value=>{f[k[3].toLowerCase()+k.slice(4,-1)]=value}
      return t[k]
    }})
    return obj
  }
  const win=ui('UIWindow'), media=ui('UIView'), photo=ui('UIImageView')
  win.addSubview_(media);media.addSubview_(photo)
  photo.f.frame=[0,162,390,520]; photo.f.image=image('A')
  let locked=false
  photo.icon=()=>({respondsToSelector_:()=>true,applicationBundleID:()=>bundle})
  photo.isEditing=()=>false;photo.window=()=>win
  const classes={
    SBLockScreenManager:{sharedInstance:()=>({isUILocked:()=>locked})},
    UIPasteboard:{generalPasteboard:()=>{pasted++;return {numberOfItems:()=>Array.isArray(offered)?offered.length:1,images:()=>offered,image:()=>offered}}},
    NSBundle:{mainBundle:()=>({bundleIdentifier:()=>bundle})},
    UIApplication:{sharedApplication:()=>({applicationState:()=>state,keyWindow:()=>activeWindow?win:null,windows:()=>[]})},
    UIColor:new Proxy({},{get:()=>()=>color}),
    UIFont:{systemFontOfSize_weight_:()=>({})}
  }
  script.runInNewContext({
    views:()=>[photo],cls:k=>classes[k]??{kind:k,alloc:()=>ui(k)},
    hook:(c,s,fn)=>{hook=fn;return true},
    after:(s,fn)=>timers.push(fn),every:(s,fn)=>tick=fn,onSwitch:fn=>toggle=fn,
    whenGone:(v,s)=>registered.push(s),log:m=>errors.push(m)
  })
  const walk=v=>[v,...v.children.flatMap(walk)], root=()=>win.children.find(v=>v!==media)
  const tree=()=>root()?walk(root()):[]
  const find=name=>walk(win).find(v=>v.f.accessibilityLabel===name)
  const tap=name=>{const b=find(name);assert.ok(b,name);hook(b.target,()=>assert.fail('wrong target'))}
  const gesture=(index,cls,props)=>{
    const g=tree().filter(v=>v.gestures.length)[index].gestures.find(g=>g.kind===cls)
    Object.assign(g.f,props);hook(g.target,()=>assert.fail('wrong target'))
  }
  function pair(w=1800,h=2400) {
    offered=[image('A'),image('B',w,h)];tap('Fotovergleich öffnen');tap('Kopierte Fotos einsetzen')
  }
  return {win,media,photo,ui,root,tap,toggle,tick,timers,errors,image,pair,hook,find,gesture,registered,
    reads:()=>opened,pastes:()=>pasted,copy:v=>{offered=v},labels:()=>tree().map(v=>v.f.text).filter(Boolean),
    shown:()=>tree().filter(v=>v.kind==='UIImageView').map(v=>v.f),
    background:()=>{locked=true;tick()},loseWindow:()=>{activeWindow=false;tick()}}
}

test('only Photos on the home screen gets a launcher, no app injection or clipboard polling',()=>{
  assert.equal(metadata.app,undefined)
  const other=prepare('another.app')
  assert.equal(other.find('Fotovergleich öffnen'),undefined)
  const a=prepare()
  a.tick();a.tap('Fotovergleich öffnen');a.tick()
  assert.equal(a.pastes(),0)
  a.tap('Kopierte Fotos einsetzen');assert.equal(a.pastes(),1)
  assert.ok(a.labels().includes('Keine passenden Bilder kopiert'))
  assert.equal(a.reads(),0)
})
test('a pair can be pasted together and the winner reused',()=>{
  const a=prepare()
  a.pair()
  assert.deepEqual(a.shown().map(v=>v.image.name),['A','B'])
  a.tap('Foto B für nächste Runde behalten')
  a.copy(a.image('C')); a.tap('Kopierte Fotos einsetzen')
  assert.deepEqual(a.shown().map(v=>v.image.name),['B','C'])
  a.background()
  assert.equal(a.root(),undefined)
})
test('multiple items over the limit are rejected, toggling removes all controls',()=>{
  const a=prepare()
  a.tap('Fotovergleich öffnen'); a.copy([1,2,3]);a.tap('Kopierte Fotos einsetzen')
  assert.equal(a.shown().length,0)
  a.toggle(false); assert.equal(a.root(),undefined);assert.equal(a.find('Fotovergleich öffnen'),undefined)
  a.toggle(true);assert.ok(a.find('Fotovergleich öffnen'))
})
test('pinch, pan, double tap, clamp, reset and rotation preserve the pair',()=>{
  const a=prepare()
  a.pair()
  const original=a.shown().map(v=>Array.from(v.frame))
  const pinch=(state,scale)=>a.gesture(0,'UIPinchGestureRecognizer',{state,scale,point:[91,320]})
  pinch(1,1);pinch(2,2)
  let [l,r]=a.shown()
  assert.equal(l.frame[2],2*original[0][2]);assert.equal(l.frame[2],r.frame[2])
  a.gesture(1,'UIPanGestureRecognizer',{state:1,delta:[0,0]})
  a.gesture(1,'UIPanGestureRecognizer',{state:2,delta:[3000,0]})
  assert.equal(l.frame[0],0);assert.equal(r.frame[0],0)
  pinch(3,30)
  assert.equal(r.frame[2],8*original[1][2])
  a.tap('Zoom zurücksetzen')
  assert.deepEqual(a.shown().map(v=>Array.from(v.frame)),original)
  for(const z of [3,1]){
    a.gesture(0,'UITapGestureRecognizer',{state:3,point:[32,280]})
    assert.equal(r.frame[2],z*original[1][2])
  }
  a.win.f.frame=[0,0,844,390];a.win.f.insets=[0,55,20,55];a.tick()
  assert.equal(a.win.children.length,2)
  assert.equal(a.shown().length,2)
  assert.ok(a.shown().every(v=>v.frame[3]>0))
  a.tap('Vergleich schließen')
  assert.equal(a.shown().length,0)
  assert.deepEqual(a.errors,[])
})
