import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import vm from 'node:vm'

const root = new URL('../tweaks/OrbitDock/', import.meta.url)
const code = readFileSync(new URL('tweak.js', root), 'utf8')
const pkg = JSON.parse(readFileSync(new URL('package.json', root), 'utf8'))

// Minimal stand-ins for the native list, its layout and target/action events.
class NSObject {
 isEqual_(o){return o===this}
 respondsToSelector_(name){return typeof this[name.replaceAll(':','_')]==='function'}
 call(name,...args){return this[name.replaceAll(':','_')](...args)}
}
class Gesture extends NSObject {
 state(){return this.status}
 name(){return this.key}
 setName_(a){this.key=a}
 isEnabled(){return this.enabled}
 setEnabled_(a){this.enabled=a}
 setMaximumNumberOfTouches_(){}
 setDelaysTouchesBegan_(){}
 requireGestureRecognizerToFail_(c){this.deps.push(c)}
 initWithTarget_action_(r,a){this.receiver=r;this.method=a;this.deps=[];this.enabled=true;return this}
 translationInView_(){return this.pos}
 velocityInView_(){return this.vel}
}
class Config extends NSObject {
 constructor(){super();this.p=4;this.l=4;}
 numberOfPortraitColumns(){return this.p}
 numberOfPortraitRows(){return 1}
 numberOfLandscapeRows(){return this.l}
 numberOfLandscapeColumns(){return 1}
 setNumberOfPortraitColumns_(a){this.p=a}
 setNumberOfLandscapeRows_(a){this.l=a}
}
class Model extends NSObject {
 constructor(){super();this.grid=[4,1];this.n=4}
 gridSize(){return this.grid.slice()}
 setGridSize_(a){if(!this.reject)this.grid=a}
 maxNumberOfIcons(){return this.grid[0]}
 numberOfIcons(){return this.n}
}
class Icon extends NSObject {
 constructor(index){super();this.id=index;this.c=[0,46];this.t=[1,0,0,1,0,0];this.hidden=false;this.gests=[];}
 center(){return this.c.slice()}
 bounds(){return [0,0,60,60]}
 transform(){return this.t.slice()}
 setTransform_(t){assert.equal(t.length,6);assert.ok(t.every(isFinite));this.t=t}
 setCenter_(c){assert.ok(c.every(isFinite));this.c=c}
 isHidden(){return this.hidden}
 setHidden_(h){this.hidden=!!h}
 gestureRecognizers(){return this.gests}
 isKindOfClass_(name){return name==='SBIconView'}
}
class List extends NSObject {
 constructor(){super();this.config=new Config();this.m=new Model();this.items=[];this.fill(4);this.gestures=[];this.on=true;this.editing=false}
 model(){return this.m}
 layout(){return this}
 layoutConfiguration(){return this.config}
 bounds(){return [0,0,360,92]}
 subviews(){return this.items.slice().reverse()}
 iconLocation(){return 'SBIconLocationDock'}
 setIconsNeedLayout(){}
 layoutIconsNow(){this.items.forEach((v,i)=>{v.c=[(i+.5)*360/this.items.length,46]})}
 fill(n){while(this.items.length<n)this.items.push(new Icon(this.items.length));this.items.length=n;this.m.n=n;this.layoutIconsNow()}
 isEditing(){return this.editing}
 window(){return this.on}
 gestureRecognizers(){return this.gestures.slice()}
 addGestureRecognizer_(g){this.gestures.push(g)}
 removeGestureRecognizer_(g){this.gestures.splice(this.gestures.indexOf(g),1)}
}
const make=(configure=()=>{})=>{
 const list=new List();const hooks={},traces=[],prefs=Object.fromEntries(pkg.prefs.filter(p=>p.key).map(p=>[p.key,p.default]));
 const ctx={
  cls(name){
   if(name==='UIView')return {beginAnimations_context_(){ctx.depth++},commitAnimations(){ctx.depth--},setAnimationBeginsFromCurrentState_(){},setAnimationDuration_(){},setAnimationCurve_(){}};
   if(name==='UIRefreshControl')return {alloc:()=>({init:()=>new NSObject()})};
   if(name==='UIPanGestureRecognizer')return {alloc:()=>new Gesture()};
   throw Error('class '+name);
  },
  hooks,traces,prefs,list,depth:0,
  views:()=>[list],log:x=>traces.push(x),whenGone:()=>{},device:{model:'iPhone15,2',duo:false},
  pref:k=>prefs[k],onPrefs:f=>ctx.prefsChanged=f,onSwitch:f=>ctx.toggle=f, every:(s,f)=>ctx.check=f,
  hook:(n,s,f)=>{hooks[s]=f;return true},
 };
 configure(ctx);vm.runInNewContext(code,ctx);
 ctx.pan=(status,x,y=0,speed=0)=>{
  assert.equal(list.gestures.length,1);const g=list.gestures[0];g.status=status;g.pos=[x,y];g.vel=[speed,0];hooks[g.method](g.receiver,()=>assert.fail('wrong callback'));assert.equal(ctx.depth,0)
 }
 return ctx
};
function centered(ctx){return ctx.list.items.find(i=>Math.abs(i.c[0]-180)<0.01&&!i.hidden).id}
function populated(n = 8) {
  const app = make(c => { c.prefs.capacity = n })
  app.list.fill(n)
  app.check()
  return app
}

test('standard Dock expands, but preserves all existing apps and restores four slots when possible', () => {
  const t = make(), l = t.list
  assert.equal(l.model().maxNumberOfIcons(), 8)
  assert.equal(l.config.p, 8)
  assert.equal(l.config.l, 8)
  assert.equal(l.gestures.length, 0)
  l.fill(8)
  t.check()
  assert.equal(l.gestures.length, 1)
  t.prefs.capacity = 6
  t.prefsChanged()
  assert.equal(l.model().maxNumberOfIcons(), 8)
  t.toggle(false)
  assert.equal(l.model().maxNumberOfIcons(), 8)
  assert.equal(l.gestures.length, 0)
  assert.ok(l.items.every(v => !v.hidden && v.transform()[0]===1 && v.transform()[3]===1))
  t.toggle(true)
  l.fill(4)
  t.check()
  assert.equal(l.model().maxNumberOfIcons(), 6)
  t.toggle(false)
  assert.equal(l.model().maxNumberOfIcons(), 4)
  assert.equal(l.config.p, 4)
  assert.equal(l.config.l, 4)
})

for (const style of ['Linear', 'Rad', 'Cover Flow']) {
  test(style + ' wraps smoothly in both directions for 6 to 10 apps', () => {
    for (let n = 6; n <= 10; n++) {
      const t = populated(n)
      t.prefs.style = style
      t.prefsChanged()
      assert.equal(centered(t), 0)
      for (const sign of [-1, 1]) {
        for (let i = 1; i <= n; i++) {
          t.pan(1, sign * 10)
          t.pan(2, sign * 48)
          t.pan(3, sign * 68)
          assert.equal(centered(t), (n - sign * i) % n)
          assert.equal(t.list.items.filter(v => !v.hidden).length, 5)
          assert.equal(t.depth, 0)
        }
      }
    }
  })
}

test('gesture priority follows App-Infos, and editing shows every tile', () => {
  const t = populated(), l = t.list
  t.pan(1, 1, -13)
  t.pan(3, 10, -85)
  assert.equal(centered(t), 0)
  const g = new Gesture()
  g.setEnabled_(true)
  g.setName_('io.github.mattisklein.appinfo.up')
  l.items[0].gests.push(g)
  t.check()
  assert.equal(l.gestures[0].deps[0], g)
  g.setEnabled_(false)
  t.check()
  assert.equal(l.gestures[0].deps.length, 0)
  l.editing = true
  t.check()
  assert.equal(l.gestures.length, 0)
  assert.ok(l.items.every(v => !v.hidden))
  l.editing = false
  t.check()
  assert.equal(l.gestures.length, 1)
})

test('interrupted drag recovers and a fast flick advances further', () => {
  const t = populated()
  t.pan(1, -12)
  t.pan(2, -60)
  t.list.gestures[0].status = 0
  t.check()
  assert.equal(centered(t), 1)
  t.pan(1, -15)
  t.pan(3, -64, 0, -1800)
  assert.equal(centered(t), 3)
  t.pan(1, -15)
  t.pan(4, -105)
  assert.equal(centered(t), 3)
})

test('drag preview adjusts only the active dock', () => {
  const t = populated()
  const copy = t.hooks['copyWithZone:']
  assert.equal(copy(t.list.model(), () => new Model()).maxNumberOfIcons(), 8)
  assert.equal(copy(new Model(), () => new Model()).maxNumberOfIcons(), 4)
})

test('refused changes roll back and foreign docks stay unchanged', () => {
  const rejected = make(c => { c.list.m.reject = true })
  assert.equal(rejected.list.config.p, 4)
  assert.equal(rejected.list.config.l, 4)
  const other = make(c => { c.list.m.grid = [5,1] })
  assert.equal(other.list.model().maxNumberOfIcons(), 5)
  const fallback = make(c => { c.hook = () => false })
  fallback.list.fill(8)
  fallback.check()
  assert.ok(fallback.list.items.every(v => !v.hidden))
})
