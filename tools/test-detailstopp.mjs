import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { Script } from 'node:vm'
const read=f=>readFileSync(new URL('../tweaks/Detailstopp/'+f,import.meta.url),'utf8')
const script=new Script(read('tweak.js'),{filename:'Detailstopp/tweak.js'})
const bundle='com.zhiliaoapp.musically'
function setup({id=bundle,kind='UISlider',options={}}={}){
  let on,tick,callback,state=0,modal=false,checks=0
  const emitted=[],values=[],steps=[],hooks=[]
  function ui(k,props={}){
    const children=[],f={frame:[0,0,390,844],...props},gestures=[]
    const obj=new Proxy({
      kind:k,f,children,gestures,layer:()=>obj,
      initWithFrame_:rect=>{f.frame=rect;return obj},
      initWithTarget_action_:(target,a)=>{obj.target=target;return obj},
      addGestureRecognizer_:g=>gestures.push(g),
      addSubview_(v){children.push(v);v.parent=obj},superview:()=>obj.parent,
      subviews:()=>children.slice(),removeFromSuperview(){if(obj.parent)obj.parent.children.splice(obj.parent.children.indexOf(obj),1);obj.parent=null},
      addTarget_action_forControlEvents_(v,a,e){assert.equal(e,64);obj.target=v},
      isKindOfClass_:c=>k===c.kind || (c.kind==='UIControl' && ['UIButton','UISlider'].includes(k)),
      isEqual_:v=>v===obj,tag:()=>f.tag,
      bounds:()=>f.frame,window:()=>win,windowLevel:()=>0,isHidden:()=>!!f.hidden,alpha:()=>1,
      isUserInteractionEnabled:()=>f.userInteractionEnabled!==false,
      isEnabled:()=>!f.disabled,isTracking:()=>false,accessibilityLabel:()=>f.accessibilityLabel,
      accessibilityIdentifier:()=>f.id,accessibilityValue:()=>f.announcement,accessibilityTraits:()=>f.traits||0,
      respondsToSelector_:()=>true,isAccessibilityElement:()=>true,
      convertRect_toView_:()=>f.frame,safeAreaInsets:()=>[50,0,34,0],
      rootViewController:()=>({presentedViewController:()=>modal}),hitTest_withEvent_:()=>target,
      allControlEvents:()=>f.events,minimumValue:()=>f.lo,maximumValue:()=>f.hi,value:()=>f.value,
      setValue_animated_(v,a){assert.equal(a,false);values.push(v);f.value=v},
      sendActionsForControlEvents_:event=>emitted.push(event),
      accessibilityIncrement(){steps.push(1);f.announcement='0:36 / 1:00'},
      accessibilityDecrement(){steps.push(-1);f.announcement='0:24 / 1:00'},
      state:()=>f.state,translationInView_:()=>f.delta
    },{get(t,key){if(typeof key==='string' && /^set[A-Z][a-zA-Z]*_$/.test(key))return val=>{f[key[3].toLowerCase()+key.slice(4,-1)]=val};return t[key]}})
    return obj
  }
  const win=ui('UIWindow')
  const target=ui(kind,{accessibilityLabel:'Video progress',value:60,lo:10,hi:110,events:4096,frame:[10,740,370,9],...options})
  win.addSubview_(target)
  const color={colorWithAlphaComponent_:()=>color}
  const classes={
    NSBundle:{mainBundle:()=>({bundleIdentifier:()=>id})},
    UIApplication:{sharedApplication:()=>({applicationState:()=>state,keyWindow:()=>win})},
    UIColor:new Proxy({},{get:()=>()=>color}),UIFont:{systemFontOfSize_weight_:()=>null}
  }
  script.runInNewContext({
    cls:k=>classes[k]||{kind:k,alloc:()=>ui(k)},onSwitch:fn=>on=fn,
    views:k=>{checks++;return win.children.filter(v=>v.isKindOfClass_({kind:k}))},
    hook:(c,s,fn)=>{hooks.push(c+'.'+s);callback=fn;return true},
    every:(s,fn)=>tick=fn,whenGone(){}
  })
  const walk=v=>[v,...v.children.flatMap(walk)],find=name=>walk(win).find(v=>v.f.accessibilityLabel===name)
  function fire(v){callback(v.target,()=>assert.fail('wrong target'))}
  function open(){fire(find('Detailstopp öffnen'));tick();tick()}
  function pan(state,dx,dy=0){
    const g=walk(win).flatMap(v=>v.gestures)[0]
    g.f.state=state;g.f.delta=[dx,dy];fire(g)
  }
  return {win,ui,target,steps,emitted,values,on,tick,open,pan,find,hooks,checks:()=>checks,
    labels:()=>walk(win).map(v=>v.f.text).filter(Boolean),
    close:()=>fire(find('Detailstopp schließen')),background:()=>{state=2;tick()},
    present:()=>{modal=true;tick()}}
}

test('TikTok only, collapsed state never examines controls',()=>{
  const meta=JSON.parse(read('package.json'))
  assert.equal(meta.app,bundle);assert.equal(meta.id,'io.github.mattisklein.detailstopp')
  assert.deepEqual(setup({id:'invalid'}).hooks,[])
  const a=setup()
  a.tick();assert.equal(a.checks(),0)
  a.open();assert.ok(a.find('Videoposition').f.userInteractionEnabled)
  a.close();const n=a.checks();a.tick();assert.equal(a.checks(),n)
  a.on(false);assert.equal(a.win.children.length,1)
  a.on(true);a.open();a.background();assert.equal(a.win.children.length,1)
})
test('native slider previews without writes, commits once on touch-up and clamps both ends',()=>{
  const a=setup()
  a.open()
  a.pan(1,0);a.pan(2,34.2);assert.deepEqual(a.values,[])
  a.pan(3,34.2)
  assert.ok(Math.abs(a.values[0]-70)<1e-8)
  assert.deepEqual(a.emitted,[4096])
  for(const distance of [-2000,2000]){a.tick();a.tick();a.pan(1,0);a.pan(3,distance)}
  assert.deepEqual(a.values.slice(1),[10,110])
  assert.deepEqual(a.emitted,[4096,4096,4096])
})
test('upward drag applies reduced gain only to subsequent motion',()=>{
  for(const [dy,divisor] of [[0,1],[-60,4],[-125,16],[-200,64]]){
    const a=setup();a.open();a.pan(1,0);a.pan(2,34.2);a.pan(2,34.2,dy);a.pan(3,68.4,dy)
    assert.ok(Math.abs(a.values[0]-(70+10/divisor))<1e-7)
  }
})
test('a generic scrubber must also expose elapsed and total times',()=>{
  const known=setup({options:{accessibilityLabel:'Scrubber',announcement:'0:20 of 0:40'}})
  known.open();known.pan(1,0);known.pan(3,34.2)
  assert.deepEqual(known.emitted,[4096])
  const other=setup({options:{accessibilityLabel:'Scrubber',announcement:'50%'}})
  other.open();assert.ok(other.labels().includes('Kein bedienbarer Videoregler'))
})
test('never touches ambiguous, disabled, hidden, unrelated or unavailable tracks',()=>{
  for(const options of [{disabled:true},{hidden:true},{accessibilityLabel:'Volume'},{accessibilityLabel:'Video progress speed'},
    {events:0},{frame:[0,10,380,10]},{hi:10},{value:NaN},{userInteractionEnabled:false}]) {
    const a=setup({options});a.open()
    assert.ok(a.labels().includes('Kein bedienbarer Videoregler'))
    a.pan(1,0);a.pan(3,80);assert.deepEqual(a.values,[])
  }
  const a=setup()
  a.win.addSubview_(a.ui('UISlider',{...a.target.f}));a.open()
  assert.ok(a.labels().includes('Mehrere Videoregler sichtbar'))
})
test('moving, hidden or cancelled control during gesture makes no changes',()=>{
  for(const end of [a=>a.target.f.value++,a=>a.target.f.hidden=true,a=>a.pan(4,70)]){
    const a=setup();a.open();a.pan(1,0);a.pan(2,70);end(a);a.pan(3,70)
    assert.deepEqual(a.values,[]);assert.deepEqual(a.emitted,[])
  }
  const b=setup();b.open();b.target.f.value++;b.tick()
  assert.ok(b.labels().includes('Bitte Clip pausieren'))
  b.present();assert.equal(b.win.children.length,1)
})
test('adjustable accessibility track uses standard individual steps and never writes an arbitrary time',()=>{
  for(const kind of ['UIControl','UIView']){
    const a=setup({kind,options:{announcement:'0:30 / 1:00',traits:4096}})
    a.open();a.pan(1,0);a.pan(2,28);a.pan(2,64,-100)
    assert.deepEqual(a.steps,[1]);a.pan(3,-80,-100)
    assert.deepEqual(a.steps,[1,-1]);assert.deepEqual(a.values,[]);assert.deepEqual(a.emitted,[])
  }
  for(const options of [{announcement:'120 s',traits:4096},{announcement:'92 %',traits:0},{announcement:'45 %',traits:4352}]){
    const a=setup({kind:'UIControl',options});a.open()
    assert.ok(a.labels().includes('Kein bedienbarer Videoregler'))
  }
})
