import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { Script } from 'node:vm'
const read = f=>readFileSync(new URL('../tweaks/Linkstapel/'+f,import.meta.url),'utf8')
const script=new Script(read('tweak.js'),{filename:'Linkstapel/tweak.js'})
const bundle='com.atebits.Tweetie2'
function setup(id=bundle) {
  let callback,tick,toggle,presented=null,board='',reads=0,appState=0
  const timers=[],writes=[],hooks=[],classes={}
  function ui(kind,fields={}) {
    const f={frame:[0,0,390,844],...fields},children=[]
    const obj=new Proxy({
      kind,f,children,layer:()=>obj,
      initWithFrame_:rect=>{f.frame=rect;return obj},
      addSubview_(v){children.push(v);v.parent=obj},superview:()=>obj.parent,
      subviews:()=>children.slice(),removeFromSuperview(){if(obj.parent)obj.parent.children.splice(obj.parent.children.indexOf(obj),1);obj.parent=null},
      addTarget_action_forControlEvents_(v,a,e){assert.equal(e,64);obj.target=v},
      isKindOfClass_:c=>kind===c.kind,isEqual_:v=>v===obj,tag:()=>f.tag,
      bounds:()=>f.frame,window:()=>win,windowLevel:()=>0,isHidden:()=>!!f.hidden,alpha:()=>1,
      text:()=>f.text,currentTitle:()=>f.title,accessibilityLabel:()=>f.label,accessibilityValue:()=>f.value,
      convertRect_toView_:()=>f.frame,contentOffset:()=>f.contentOffset||[0,0],
      safeAreaInsets:()=>[50,0,34,0],rootViewController:()=>({presentedViewController:()=>presented}),
      bringSubviewToFront_(){},
    },{get(t,k){if(typeof k==='string' && /^set[A-Z].*_$/.test(k)) return value=>{f[k[3].toLowerCase()+k.slice(4,-1)]=value};return t[k]}})
    return obj
  }
  const win=ui('UIWindow')
  const color={colorWithAlphaComponent_:()=>color}
  Object.assign(classes,{
    NSBundle:{mainBundle:()=>({bundleIdentifier:()=>id})},
    UIApplication:{sharedApplication:()=>({applicationState:()=>appState,keyWindow:()=>win})},
    UIPasteboard:{generalPasteboard:()=>({string:()=>{reads++;return board},setString_:v=>writes.push(v)})},
    UIColor:new Proxy({},{get:()=>()=>color}),UIFont:{systemFontOfSize_weight_:()=>null}
  })
  script.runInNewContext({
    cls:k=>classes[k]||{kind:k,alloc:()=>ui(k)},onSwitch:fn=>toggle=fn,
    hook:(c,s,fn)=>{hooks.push(c+'.'+s);callback=fn;return true},
    after:(s,fn)=>timers.push(fn),every:(s,fn)=>tick=fn,whenGone(){}
  })
  const walk=v=>[v,...v.children.flatMap(walk)],find=name=>walk(win).find(v=>v.f.accessibilityLabel===name)
  function share(url,{other,hidden,copy=true}={}) {
    const sheet=ui('UIView')
    if(copy)sheet.addSubview_(ui('UIButton',{title:'Link kopieren',frame:[0,650,250,44]}))
    const label=ui('UILabel',{text:url,hidden,frame:[10,580,350,38]})
    sheet.addSubview_(label)
    if(other)sheet.addSubview_(ui('UILabel',{text:other,frame:[10,540,350,38]}))
    win.addSubview_(sheet)
    presented={presentedViewController:()=>null,viewIfLoaded:()=>sheet}
    tick()
    return label
  }
  return {win,share,toggle,hooks,tick,writes,find,reads:()=>reads,
    paste:v=>{board=v},background:()=>{appState=2;tick()},labels:()=>walk(win).map(v=>v.f.text).filter(Boolean),
    tap:name=>{const b=find(name);assert.ok(b,name);callback(b.target,()=>assert.fail('wrong target'))},
    flush:()=>timers.splice(0).forEach(fn=>fn())}
}

test('X only, unrelated presentations or hidden and ambiguous URLs offer no shortcut',()=>{
  const p=JSON.parse(read('package.json'))
  assert.equal(p.app,bundle);assert.equal(p.id,'io.github.mattisklein.linkstapel')
  assert.equal(setup('other').win.children.length,0)
  for(const options of [{copy:false},{hidden:true},{other:'https://x.com/b/status/4321'}]) {
    const a=setup()
    a.share('https://x.com/a/status/1234',options)
    assert.equal(a.find('Post hinzufügen'),undefined)
    assert.equal(a.reads(),0)
  }
})
test('visible share action revalidates the same post on tap and never looks at clipboard',()=>{
  const a=setup()
  assert.deepEqual(a.hooks,['UIPageControl.updateCurrentPageDisplay'])
  const label=a.share('https://x.com/a/status/1234?s=20')
  label.f.text='https://x.com/b/status/3333'
  a.tap('Post hinzufügen');a.flush()
  assert.ok(a.labels().includes('Stapel · 0'))
  a.tick();a.tap('Post hinzufügen')
  a.tap('Linkstapel öffnen');a.tap('Alle kopieren')
  assert.equal(a.reads(),0)
  assert.deepEqual(a.writes,['https://x.com/b/status/3333'])
})
test('explicit insert accepts only whole post URLs, deduplicates, sorts and copies lines',()=>{
  const a=setup()
  a.tap('Linkstapel öffnen')
  assert.equal(a.win.children[0].f.tag,17379001)
  assert.equal(a.reads(),0)
  for(const v of ['hello','https://x.com.example/test/status/234','https://x.com/messages/42',
    'https://x.com/test/status/1234\nprivate','https://twitter.com/post/status/12345?s=42',
    'https://x.com/post/status/12345/video/1','https://x.com/i/web/status/6789','https://x.com/ok/status/99']) {
    a.paste(v);a.tap('Post-Link einsetzen')
  }
  a.tick();a.flush()
  assert.equal(a.reads(),8)
  assert.deepEqual(a.writes,[])
  a.tap('Link 2 nach oben');a.tap('Link 2 nach unten');a.tap('Link 2 entfernen')
  a.tap('Alle kopieren')
  assert.deepEqual(a.writes,['https://x.com/i/status/6789\nhttps://x.com/post/status/12345'])
  a.tap('Schließen')
  assert.equal(a.win.children[0].f.tag,0)
  a.toggle(false)
  assert.equal(a.win.children.length,0)
  a.toggle(true)
  assert.ok(a.labels().includes('Stapel · 0'))
  a.background();assert.equal(a.win.children.length,0)
})
