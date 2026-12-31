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
  const classes={
    UIPasteboard:{generalPasteboard:()=>{pasted++;return {image:()=>offered}}},
    NSBundle:{mainBundle:()=>({bundleIdentifier:()=>bundle})},
    UIApplication:{sharedApplication:()=>({applicationState:()=>state,keyWindow:()=>activeWindow?win:null,windows:()=>[]})},
    UIColor:new Proxy({},{get:()=>()=>color}),
    UIFont:{systemFontOfSize_weight_:()=>({})}
  }
  script.runInNewContext({
    cls:k=>classes[k]??{kind:k,alloc:()=>ui(k)},
    hook:(c,s,fn)=>{hook=fn;return true},
    after:(s,fn)=>timers.push(fn),every:(s,fn)=>tick=fn,onSwitch:fn=>toggle=fn,
    whenGone:(v,s)=>registered.push(s),log:m=>errors.push(m)
  })
  const walk=v=>[v,...v.children.flatMap(walk)], root=()=>win.children.find(v=>v!==media)
  const tree=()=>root()?walk(root()):[]
  const find=name=>tree().find(v=>v.f.accessibilityLabel===name)
  const tap=name=>{const b=find(name);assert.ok(b,name);hook(b.target,()=>assert.fail('wrong target'))}
  const gesture=(index,cls,props)=>{
    const g=tree().filter(v=>v.gestures.length)[index].gestures.find(g=>g.kind===cls)
    Object.assign(g.f,props);hook(g.target,()=>assert.fail('wrong target'))
  }
  function pair(w=1800,h=2400) {
    tap('Foto A wählen');photo.f.image=image('B',w,h);tap('Foto B wählen')
  }
  return {win,media,photo,ui,root,tap,toggle,tick,timers,errors,image,pair,hook,find,gesture,registered,
    reads:()=>opened,pastes:()=>pasted,copy:v=>{offered=v},labels:()=>tree().map(v=>v.f.text).filter(Boolean),
    shown:()=>tree().filter(v=>v.kind==='UIImageView').map(v=>v.f),
    background:()=>{state=2;tick()},loseWindow:()=>{activeWindow=false;tick()}}
}

test('limited to Photos, never looks at image data until a deliberate choice',()=>{
  assert.equal(metadata.id,'io.github.mattisklein.vergleich')
  assert.equal(metadata.app,'com.apple.mobileslideshow')
  assert.equal(metadata.version,'0.1.0')
  assert.equal(prepare('com.apple.springboard').root(),undefined)
  const a=prepare()
  a.tick();a.tick()
  assert.equal(a.reads(),0)
  assert.deepEqual(a.registered,['setHidden:','removeFromSuperview'])
  assert.deepEqual(a.labels(),['A wählen'])
  a.pair()
  assert.deepEqual(a.shown().map(v=>v.image.name),['A','B'])
  assert.equal(a.reads(),2)
  assert.equal(a.errors.length,0)
})

test('same photo is rejected and stale hints do not close a newer round',()=>{
  const a=prepare()
  a.tap('Foto A wählen');a.tap('Foto B wählen')
  assert.ok(a.labels().includes('Bitte ein anderes Foto öffnen'))
  a.photo.f.image=a.image('B');a.tap('Foto B wählen')
  a.timers.forEach(fn=>fn())
  a.tap('Foto B für nächste Runde behalten')
  assert.deepEqual(a.shown().map(v=>v.image.name),['B'])
  a.photo.f.image=a.image('C');a.tap('Foto B wählen')
  assert.deepEqual(a.shown().map(v=>v.image.name),['B','C'])
  a.tap('Foto A für nächste Runde behalten')
  a.tap('Auswahl verwerfen')
  assert.equal(a.shown().length,0)
  assert.equal(a.photo.f.image.name,'C')
  assert.deepEqual(a.errors,[])
})

test('hidden, off-center, small, obscured and missing previews are ignored',()=>{
  for(const change of [
    a=>a.photo.f.hidden=true,a=>a.photo.f.frame=[0,250,100,100],
    a=>a.photo.f.frame=[400,0,390,844],a=>a.photo.f.alpha=0.1,
    a=>a.photo.f.frame=[140,370,110,110],a=>a.media.f.hidden=true,
    a=>{const cover=a.ui('UIView');cover.f.backgroundColor={isEqual_:()=>false};a.media.addSubview_(cover)}
  ]) {
    const a=prepare()
    change(a);a.tap('Foto A wählen')
    assert.equal(a.reads(),0)
    assert.equal(a.shown().length,0)
    assert.ok(a.labels().some(s=>s.includes('Kein Einzelbild')))
    a.tap('Hinweis schließen');assert.deepEqual(a.labels(),['A wählen'])
    assert.equal(a.pastes(),0)
  }
  const b=prepare()
  b.photo.f.image=null;b.tap('Foto A wählen')
  assert.equal(b.shown().length,0)
})

test('fallback only requests the copied image after a dedicated tap for each pick',()=>{
  const a=prepare()
  assert.equal(a.find('Kopiertes Foto einsetzen'),undefined)
  a.photo.f.image=null;a.tap('Foto A wählen');a.tick()
  assert.equal(a.pastes(),0)
  assert.ok(a.labels().includes('Fotos → Teilen → Foto kopieren'))
  a.tap('Kopiertes Foto einsetzen')
  assert.equal(a.pastes(),1)
  assert.ok(a.labels().includes('Kein kopiertes Foto verfügbar'))
  a.copy(a.image('Urlaub'));a.tap('Kopiertes Foto einsetzen')
  assert.deepEqual(a.shown().map(v=>v.image.name),['Urlaub'])
  a.tap('Foto B wählen');a.tick()
  assert.equal(a.pastes(),2)
  a.copy(a.image('Meer'));a.tap('Kopiertes Foto einsetzen')
  assert.deepEqual(a.shown().map(v=>v.image.name),['Urlaub','Meer'])
  a.tap('Foto A für nächste Runde behalten');a.tap('Auswahl verwerfen')
  a.toggle(false);a.tick()
  assert.equal(a.pastes(),3)
  assert.deepEqual(a.errors,[])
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

test('unrelated UI actions pass through, disabling or leaving Photos discards all picks',()=>{
  for(const exit of [a=>a.toggle(false),a=>a.background(),a=>a.loseWindow()]){
    const a=prepare()
    a.pair(3200,1200)
    const b=a.ui('UIPageControl');b.f.tag=a.find('Zoom zurücksetzen').target.f.tag
    let calls=0;a.hook(b,()=>calls++)
    assert.equal(calls,1)
    exit(a);a.tick()
    assert.equal(a.root(),undefined)
    assert.equal(a.win.children.length,1)
    assert.equal(a.photo.f.image.name,'B')
    assert.deepEqual(a.errors,[])
  }
  const a=prepare()
  a.pair();a.toggle(false);a.toggle(true)
  assert.deepEqual(a.labels(),['A wählen'])
})
