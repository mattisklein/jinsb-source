import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { Script } from 'node:vm'

const code=new Script(readFileSync(new URL('../tweaks/Breitbild/tweak.js',import.meta.url),'utf8'))

function native(fields) {
  return Object.assign(fields,{
    respondsToSelector_(name) { return name in this || name.replace(/:/g,'_') in this },
    call(name,...args) {
      const field=this[name] ?? this[name.replace(/:/g,'_')]
      return typeof field==='function' ? field.apply(this,args) : field
    }
  })
}
function quiche({mode='Mitdrehen',geometry=true}={}) {
  const size=[0,0,390,844]
  const requests=[],timers=new Set()
  const scene=native({
    activationState:0,coordinateSpace:native({bounds:size}),effectiveGeometry:native({interfaceOrientation:1}),
    requestGeometryUpdateWithPreferences_errorHandler_(mask,cb){assert.equal(cb,null);requests.push(mask)}
  })
  const win=native({bounds:size,windowScene:scene,alpha:1})
  const browser=native({viewIfLoaded:native({bounds:size,alpha:1,window:win})})
  const player=native({viewIfLoaded:native({bounds:size,alpha:1,window:win}),'isKindOfClass:':c=>c==='AVPlayerViewController',presentingViewController:browser})
  win.rootViewController=browser
  const app=native({windows:[win],applicationState:0})
  const phone=native({orientation:1,listeners:0,beginGeneratingDeviceOrientationNotifications(){this.listeners++},endGeneratingDeviceOrientationNotifications(){this.listeners--}})
  const classes={
    UIApplication:native({sharedApplication:app}),UIDevice:native({currentDevice:phone}),
    UIWindowSceneGeometryPreferencesIOS:geometry?{alloc:()=>({initWithInterfaceOrientations_:mask=>mask})}:null,
    AVPlayerViewController:'AVPlayerViewController'
  }
  let toggle,prefs
  code.runInNewContext({
    cls:k=>classes[k] || null,
    pref:()=>mode,onPrefs:f=>{prefs=f},onSwitch:f=>{toggle=f},log(){},
    every(delay,fn){timers.add(fn);return ()=>timers.delete(fn)}
  })
  function tick(times=1){while(times-->0)for(const f of [...timers])f()}
  return {scene,win,app,browser,player,requests,phone,timers,tick,toggle,
    play(){browser.presentedViewController=player;tick()},
    close(){browser.presentedViewController=null;tick(2)},
    changeMode(m){mode=m;prefs()}}
}
test('Quiche only requests a stable orientation in a presented player, then restores the previous one',()=>{
  const s=quiche()
  s.phone.orientation=3
  s.tick(2)
  assert.deepEqual(s.requests,[])
  s.play()
  assert.equal(s.phone.listeners,1)
  s.tick(5)
  assert.deepEqual(s.requests,[8])
  s.scene.effectiveGeometry.interfaceOrientation=3
  s.phone.orientation=4
  s.tick(2)
  s.close()
  assert.deepEqual(s.requests,[8,16,2])
  assert.equal(s.phone.listeners,0)
})
test('inline, compact, hidden, PiP and background content never triggers a request',()=>{
  for (const kind of ['inline','compact','hidden','pip','background','window']) {
    const s=quiche({mode:'Direkt quer'})
    if(kind==='inline')s.browser.childViewControllers=[s.player]
    if(kind==='compact')s.player.viewIfLoaded.bounds=[0,0,390,220]
    if(kind==='hidden')s.player.viewIfLoaded.isHidden=true
    if(kind==='pip')s.player.isPictureInPictureActive=true
    if(kind==='background')s.scene.activationState=2
    if(kind==='window')s.win.bounds=[0,0,120,240]
    if(kind!=='inline')s.play()
    s.tick(3)
    assert.equal(s.phone.listeners,0,kind)
    assert.deepEqual(s.requests,[])
  }
})
test('flat, unstable and upside down are ignored, including during transient layout gaps',()=>{
  const s=quiche()
  s.play()
  for (const v of [3,0,4,5,6,6,2,2,1,1]){s.phone.orientation=v;s.tick()}
  s.player.viewIfLoaded.alpha=0;s.tick()
  s.player.viewIfLoaded.alpha=1;s.tick()
  assert.equal(s.phone.listeners,1)
  s.close()
  assert.deepEqual(s.requests,[])
})
test('direct landscape works without a sensor event and cancellation balances subscription and timers',()=>{
  const s=quiche()
  s.phone.orientation=0
  s.play()
  s.changeMode('Direkt quer')
  s.tick(5)
  assert.deepEqual(s.requests,[24])
  s.toggle(false);s.toggle(false)
  assert.deepEqual(s.requests,[24,2])
  assert.equal(s.phone.listeners,0)
  assert.equal(s.timers.size,0)
  s.toggle(true)
  assert.equal(s.timers.size,1)
  s.app.applicationState=2;s.tick()
  assert.equal(s.phone.listeners,0)
})
test('missing UIKit support leaves Quiche untouched',()=>{
  const s=quiche({geometry:false})
  s.play()
  assert.equal(s.timers.size,0)
  assert.equal(s.phone.listeners,0)
})

test('Quiche Browser is the published target',()=>{
 const meta=JSON.parse(readFileSync(new URL('../tweaks/Breitbild/package.json',import.meta.url)))
 assert.equal(meta.app,'org.quiche.Browser')
})
