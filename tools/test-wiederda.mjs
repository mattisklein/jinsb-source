import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { Script } from 'node:vm'

const folder=new URL('../tweaks/WiederDa/',import.meta.url)
const meta=JSON.parse(readFileSync(new URL('package.json',folder),'utf8'))
const script=new Script(readFileSync(new URL('tweak.js',folder),'utf8'))
const other=new Script(readFileSync(new URL('../Zeitfenster/tweak.js',folder),'utf8'))

function make({auto=true,explicit=true,combined=false}={}) {
  const logs=[], hooks={}, polling=[], switches=[], delayed=[]
  let shown
  class Obj {
    constructor(kind,frame=[0,0,390,844],parent=null,value=''){
      this.kind=kind;this.frame=frame;this.children=[];this.value=value;this.gests=[]
      if(parent)parent.addSubview_(this)
    }
    init(){return this}
    initWithFrame_(frame){this.frame=frame;return this}
    bounds(){return [0,0,this.frame[2],this.frame[3]]}
    convertRect_toView_(){return this.frame}
    isEqual_(o){return o===this}
    isKindOfClass_(c){return c.kind===this.kind}
    isKeyWindow(){return true}
    superview(){return this.parent || null}
    nextResponder(){return this.owner || this.parent}
    addSubview_(c){c.removeFromSuperview();this.children.push(c);c.parent=this}
    removeFromSuperview(){if(this.parent)this.parent.children=this.parent.children.filter(c=>c!==this);this.parent=null}
    isDescendantOfView_(v){return this===v || !!(this.parent && this.parent.isDescendantOfView_(v))}
    window(){return this.isDescendantOfView_(win)?win:null}
    isHidden(){return false}
    alpha(){return 1}
    isUserInteractionEnabled(){return true}
    accessibilityIdentifier(){return this.id || ''}
    accessibilityLabel(){return this.value}
    currentTitle(){return this.value}
    text(){return this.value}
    layer(){return this}
    titleLabel(){return this}
    setText_(x){this.value=x}
    setTitle_forState_(x){this.value=x}
    setFrame_(x){this.frame=x}
    setTag_(x){this.tagValue=x}
    setMinimumPressDuration_(x){this.duration=x}
    setName_(x){this.gestureName=x}
    setCancelsTouchesInView_(){} setDelaysTouchesBegan_(){} setDelaysTouchesEnded_(){}
    setBackgroundColor_(){} setCornerRadius_(){} setClipsToBounds_(){}
    setFont_(){} setTitleColor_forState_(){} setTextColor_(){} setTextAlignment_(){}
    setAdjustsFontSizeToFitWidth_(){} setUserInteractionEnabled_(){}
    addGestureRecognizer_(g){this.gests.push(g)}
    removeGestureRecognizer_(g){this.gests=this.gests.filter(a=>a!==g)}
    initWithTarget_action_(r,action){this.addTarget_action_forControlEvents_(r,action);return this}
    addTarget_action_forControlEvents_(r,action){this.fire=()=>hooks[r.kind+'.'+action](r,()=>assert.fail('wrong target'))}
    state(){return 1}
    locationInView_(){return [this.x ?? 100,20]}
  }
  const win=new Obj('UIWindow')
  const bar=new Obj('mini',[8,712,374,60],win)
  const button=new Obj('UIButton',[304,720,44,44],bar,'Pause')
  if(explicit)button.id='miniPlayer.playPauseButton'
  new Obj('UILabel',[64,720,154,22],bar,'Musik')
  class Screen extends Obj{
    constructor(id,offset=0){
      super('UIViewController')
      this.root=new Obj('content')
      const list=this.list=new Obj('UICollectionView',[0,80,390,610],this.root)
      list.id=id;list.y=offset;list.owner=this
      list.isDragging=()=>!!list.drag;list.isDecelerating=()=>false
      list.contentOffset=()=>[0,list.y]
      list.contentSize=()=>[390,list.extent || 2400]
      list.adjustedContentInset=()=>[0,0,10,0]
      list.setContentOffset_animated_=([,y],animated)=>{assert.equal(animated,false);list.y=y}
    }
    navigationController(){return this.nav}
    parentViewController(){return this.nav}
    presentedViewController(){return null}
    view(){return this.root}
  }
  function show(c){
    if(shown)shown.root.removeFromSuperview()
    shown=c;win.addSubview_(shown.root)
  }
  class Navigation extends Obj{
    constructor(c){super('UINavigationController');this.stack=[c];c.nav=this}
    viewControllers(){return this.stack.slice()}
    topViewController(){return this.stack.at(-1)}
    transitionCoordinator(){return this.transition}
    presentedViewController(){return null}
    tabBarController(){return this.tabs}
    push(c){this.stack.push(c);c.nav=this;show(c)}
    popToViewController_animated_(target,animated){
      assert(!animated);assert(this.stack.includes(target))
      for(const ctrl of this.stack.splice(this.stack.indexOf(target)+1))ctrl.nav=null
      show(target)
    }
    setViewControllers_animated_(stack,animated){
      assert(!animated);this.stack=stack.slice()
      for(const ctrl of this.stack)ctrl.nav=this
      show(this.topViewController())
    }
  }
  const playlist=new Screen('Playlist',630), album=new Screen('Album',475)
  const nav=new Navigation(playlist), second=new Navigation(album)
  const tabs={selected:nav,selectedViewController(){return this.selected},viewControllers:()=>[nav,second],
    setSelectedViewController_(v){this.selected=v;show(v.topViewController())}}
  nav.tabs=tabs;second.tabs=tabs;show(playlist)
  const walk=v=>[v,...v.children.flatMap(walk)]
  const color={colorWithAlphaComponent_(){return color}}
  const api={
    views:kind=>walk(win).filter(v=>v.kind===kind),
    cls(kind){
      if(kind==='UIApplication')return {sharedApplication:()=>({applicationState:()=>0})}
      if(kind==='UIColor')return new Proxy({},{get:()=>()=>color})
      if(kind==='UIFont')return {systemFontOfSize_weight_(){}}
      return {kind,alloc:()=>new Obj(kind)}
    },
    hook(k,sel,fn){assert(!hooks[k+'.'+sel]);hooks[k+'.'+sel]=fn;return true},
    after(s,fn){if(s<2)delayed.push(fn)},
    log(...a){logs.push(a)},whenGone(){},pref:key=>key==='automatic'?auto:undefined,
    every(s,fn){polling.push(fn);return ()=>polling.splice(polling.indexOf(fn),1)},
    onSwitch(fn){switches.push(fn)},onPrefs(){}
  }
  script.runInNewContext(api)
  if(combined)other.runInNewContext(api)
  function flush(){while(delayed.length)delayed.shift()();assert.deepEqual(logs,[])}
  return {
    bar,playlist,album,nav,second,tabs,hooks,
    disable:()=>switches[0](false),enable:()=>switches[0](true),
    hold(x=90){assert.equal(bar.gests.length,1);const g=bar.gests[0];g.x=x;g.fire();flush()},
    back:()=>bar.children.find(x=>x.value==='Zur Entdeckung'),
    tap(){this.back().fire();flush()},
    tick(){for(const fn of polling)fn();flush()},
    albums(){nav.push(new Screen('Album'));nav.push(album)},
    shown:()=>shown
  }
}

test('remembers a visible playlist and restores both positions through multiple screens',()=>{
  assert.equal(meta.app,'com.spotify.client')
  const s=make()
  s.playlist.list.y=710;s.tick()
  s.albums();s.tick()
  s.playlist.list.y=0;s.hold()
  assert.equal(s.shown(),s.playlist)
  assert.equal(s.playlist.list.y,710)
  assert.equal(s.nav.stack.length,1)
  s.album.list.y=0;s.tap()
  assert.equal(s.shown(),s.album)
  assert.equal(s.album.list.y,475)
  assert.equal(s.nav.stack.length,3)
  assert(!s.back())
})

test('manual mark and tab switching preserve native tab histories',()=>{
  const s=make({auto:false,explicit:false})
  s.hold()
  s.tabs.setSelectedViewController_(s.second)
  s.tick();s.hold()
  assert.equal(s.shown(),s.playlist)
  s.tap()
  assert.equal(s.shown(),s.album)
  assert.equal(s.nav.stack.length,1)
  assert.equal(s.second.stack.length,1)
})

test('ignore controls and changing views, clamp offset and detach on disable',()=>{
  const s=make();s.albums()
  s.hold(350);assert.equal(s.shown(),s.album)
  s.nav.transition=true;s.hold();assert.equal(s.shown(),s.album)
  s.nav.transition=false;s.playlist.list.extent=800;s.hold()
  assert.equal(s.playlist.list.y,200)
  s.disable()
  assert.equal(s.bar.gests.length,0);assert(!s.back())
  s.enable();s.tick()
  assert.equal(s.bar.gests.length,1)
})

test('never overwrite navigation changes after returning to the origin',()=>{
  const s=make()
  s.albums();s.hold();assert(s.back())
  s.nav.push(s.album);s.tick()
  assert(!s.back())
  assert.equal(s.shown(),s.album)
})

test('both Spotify packages can register and run at the same time',()=>{
  const s=make({combined:true})
  assert.deepEqual(Object.keys(s.hooks).sort(),['UIPageControl.updateCurrentPageDisplay','UIRefreshControl.endRefreshing'])
  s.albums();s.tick();s.hold();s.tap()
  assert.equal(s.shown(),s.album)
})
