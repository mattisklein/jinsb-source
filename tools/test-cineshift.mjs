import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { Script } from 'node:vm'

const folder = new URL('../tweaks/CineShift/',import.meta.url)
const code = new Script(readFileSync(new URL('tweak.js',folder),'utf8'))
const meta = JSON.parse(readFileSync(new URL('package.json',folder)))

function native(fields) {
  return Object.assign(fields,{
    respondsToSelector_(name) { return name in this || name.replace(/:/g,'_') in this },
    call(name,...args) {
      const field = this[name] ?? this[name.replace(/:/g,'_')]
      return typeof field === 'function' ? field.apply(this,args) : field
    }
  })
}

function quiche({mode,geometry=true,initial=1,apply=true,av=true,wk=false}={}) {
  const size = [0,0,390,844]
  const requests = [], timers = new Set(), pages = [], logs = []
  const scene = native({
    activationState:0,
    effectiveGeometry:native({interfaceOrientation:initial,coordinateSpace:native({bounds:size})}),
    requestGeometryUpdateWithPreferences_errorHandler_(mask,cb) {
      if (cb !== null) throw Error('Unexpected handler')
      requests.push(mask)
      if (apply) this.effectiveGeometry.interfaceOrientation = mask === 2 ? 1 : mask === 16 ? 4 : 3
    }
  })
  const win = native({bounds:size,windowScene:scene,alpha:1,windowLevel:0})
  const controller = (name,w=win) => native({
    viewIfLoaded:native({bounds:size,alpha:1,window:w}),
    'isKindOfClass:':c=>c===name
  })
  const browser = controller('Browser'), player = controller('AVPlayerViewController')
  win.rootViewController = browser
  scene.windows = [win]
  const app = native({windows:[win],connectedScenes:native({allObjects:[scene]}),applicationState:0})
  const phone = native({orientation:1,listeners:0,
    beginGeneratingDeviceOrientationNotifications(){this.listeners++},
    endGeneratingDeviceOrientationNotifications(){this.listeners--}})
  const classes = {
    UIApplication:native({sharedApplication:app}),UIDevice:native({currentDevice:phone}),
    UIWindowSceneGeometryPreferencesIOS:geometry?{alloc:()=>({initWithInterfaceOrientations_:mask=>mask})}:null,
    AVPlayerViewController:av?'AVPlayerViewController':null,
    AVFullScreenViewController:av?'AVFullScreenViewController':null,
    WKWebView:wk?'WKWebView':null
  }
  const page = native({window:win,alpha:1,_allMediaPresentationsClosed:true,
    _isShowingVideoPictureInPicture:false,_isInFullscreen:false,fullscreenState:0})
  if (wk) pages.push(page)
  let toggle, prefs
  code.runInNewContext({
    cls:k=>classes[k] || null, pref:k=>k==='playback'?mode:'Mitdrehen',
    onPrefs:f=>{prefs=f}, onSwitch:f=>{toggle=f}, log:m=>logs.push(m),
    views:k=>k==='WKWebView'?pages:[],
    every(delay,fn){timers.add(fn);return ()=>timers.delete(fn)}
  })
  function tick(times=1){while(times-->0)for(const f of [...timers])f()}
  return {scene,win,app,browser,player,requests,phone,timers,tick,toggle,controller,page,logs,
    play(){browser.presentedViewController=player;tick()},
    close(){browser.presentedViewController=null;tick(2)},
    changeMode(m){mode=m;prefs()}}
}

test('CineShift replaces Breitbild for Quiche with direct landscape by default',()=>{
  assert.equal(meta.app,'org.quiche.Browser')
  assert.equal(meta.id,'io.github.mattisklein.breitbild')
  assert.equal(meta.name,'CineShift')
  assert.equal(meta.prefs.find(p=>p.key==='playback').default,'Direkt quer')
})

test('direct without a sensor event, returns upright on close and releases the scene',()=>{
  const s = quiche()
  s.phone.orientation=0
  s.play()
  assert.deepEqual(s.requests,[24])
  s.tick(10)
  assert.equal(s.phone.listeners,0)
  s.close()
  assert.deepEqual(s.requests,[24,2])
  s.tick(15)
  s.scene.effectiveGeometry.interfaceOrientation=3
  s.tick(10)
  assert.deepEqual(s.requests,[24,2])
  assert.equal(s.timers.size,1)
  assert.deepEqual(s.logs,[])
})

test('portrait on exit even if already landscape when the player was detected',()=>{
  for (const initial of [3,4]) {
    const s = quiche({initial})
    s.play()
    assert.deepEqual(s.requests,[])
    s.close()
    assert.deepEqual(s.requests,[2])
  }
})

test('nested player in a dedicated WebKit window from connectedScenes',()=>{
  const s = quiche()
  const w = native({...s.win,windowLevel:1001})
  w.rootViewController=s.controller('UIViewController',w)
  const video=s.controller('AVPlayerViewController',w)
  w.rootViewController.childViewControllers=[video]
  s.scene.windows.push(w)
  video.viewIfLoaded.bounds=[0,0,390,200]
  s.tick()
  assert.deepEqual(s.requests,[])
  video.viewIfLoaded.bounds=w.bounds
  s.tick()
  s.scene.windows.pop()
  s.tick(2)
  assert.deepEqual(s.requests,[24,2])
})

test('AV full-screen container, old scene geometry, temporary overlay, then PiP',()=>{
  const s = quiche()
  s.scene.coordinateSpace=s.scene.effectiveGeometry.coordinateSpace
  delete s.scene.effectiveGeometry.coordinateSpace
  delete s.app.connectedScenes
  const full = s.controller('AVFullScreenViewController')
  s.browser.presentedViewController=full
  s.tick()
  full.presentedViewController=s.controller('Alert')
  s.tick(4)
  assert.deepEqual(s.requests,[24])
  full.isPictureInPictureActive=true
  s.tick(2)
  assert.deepEqual(s.requests,[24,2])
})

test('WebKit presentation flags work without an AV controller',()=>{
  const s = quiche({wk:true,av:false})
  s.page._allMediaPresentationsClosed=0
  s.tick()
  assert.deepEqual(s.requests,[24])
  s.page._isShowingVideoPictureInPicture=true
  s.tick(2)
  assert.deepEqual(s.requests,[24,2])
})

test('WebKit does not confuse HTML fullscreen, absent selectors and PiP with native video',()=>{
  for (const flag of ['_allMediaPresentationsClosed','_isInFullscreen','fullscreenState','_isShowingVideoPictureInPicture','isHidden']) {
    const s = quiche({wk:true})
    s.page._allMediaPresentationsClosed=false
    s.page[flag]=1
    s.tick(7)
    delete s.page[flag]
    if (flag!=='isHidden') s.tick(7)
    assert.deepEqual(s.requests,[],flag)
  }
})

test('inline, compact, hidden, PiP and background content never trigger a request',()=>{
  for (const kind of ['inline','compact','hidden','pip','background','window','dismissing']) {
    const s = quiche()
    if (kind==='inline') s.browser.childViewControllers=[s.player]
    if (kind==='compact') s.player.viewIfLoaded.bounds=[0,0,390,220]
    if (kind==='hidden') s.player.viewIfLoaded.isHidden=true
    if (kind==='pip') s.player.isPictureInPictureActive=true
    if (kind==='background') s.scene.activationState=2
    if (kind==='window') s.win.bounds=[0,0,120,240]
    if (kind==='dismissing') s.player.isBeingDismissed=true
    if (kind!=='inline') s.play()
    s.tick(3)
    assert.deepEqual(s.requests,[],kind)
  }
})

test('temporary layout loss and a new fullscreen video cancel any stale return',()=>{
  const s = quiche()
  s.play()
  s.player.viewIfLoaded.alpha=0
  s.tick()
  s.player.viewIfLoaded.alpha=1
  s.tick()
  assert.deepEqual(s.requests,[24])
  s.close()
  s.play()
  s.tick(20)
  assert.deepEqual(s.requests,[24,2,24])
  s.close()
  assert.deepEqual(s.requests,[24,2,24,2])
})

test('a late rotation after a quick close is corrected and retries are bounded',()=>{
  const s = quiche({apply:false})
  s.play()
  s.close()
  s.scene.effectiveGeometry.interfaceOrientation=4
  s.tick(30)
  assert.deepEqual(s.requests,[24,2,2])
  const blocked = quiche({apply:false})
  blocked.play()
  blocked.tick(30)
  assert.deepEqual(blocked.requests,[24,24])
})

test('retry when iOS ignores the first portrait request during dismissal',()=>{
  const s = quiche({initial:3,apply:false})
  s.play()
  s.close()
  s.tick(4)
  assert.deepEqual(s.requests,[2,2])
  s.scene.effectiveGeometry.interfaceOrientation=1
  s.tick(10)
  assert.deepEqual(s.requests,[2,2])
})

test('do not rotate in the background, check actual player on resume',()=>{
  const s = quiche()
  s.play()
  s.app.applicationState=2
  s.tick(5)
  s.app.applicationState=0
  s.tick(2)
  assert.deepEqual(s.requests,[24])
  s.scene.activationState=1
  s.close()
  assert.deepEqual(s.requests,[24])
  s.scene.activationState=0
  s.tick(2)
  assert.deepEqual(s.requests,[24,2])
})

test('side preferences, legacy follow mode, timers and disable',()=>{
  const s = quiche({mode:'Insel rechts'})
  s.play()
  s.changeMode('Insel links')
  s.changeMode('Mitdrehen')
  assert.equal(s.phone.listeners,1)
  s.phone.orientation=4
  s.tick(2)
  assert.deepEqual(s.requests,[16,8,16])
  s.toggle(false);s.toggle(false)
  assert.deepEqual(s.requests,[16,8,16,2])
  assert.equal(s.phone.listeners,0)
  assert.equal(s.timers.size,0)
  s.toggle(true)
  assert.equal(s.timers.size,1)
  s.scene.activationState=-1
  s.tick()
  assert.equal(s.phone.listeners,0)
})

test('missing UIKit support leaves Quiche untouched',()=>{
  const s = quiche({geometry:false})
  s.play()
  assert.equal(s.timers.size,0)
  assert.equal(s.phone.listeners,0)
})
