import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {Script} from 'node:vm'
function fixture(){
  const nodes=()=>[],hooks={},toggles=[],polls=[]
  let state=0,reads=0,clipboard=''
  function ui(kind){
    const children=nodes(),gestures=nodes(),fields={}
    const target=new Proxy({
      kind,fields,children,gestures,isEqual_:v=>v===target,tag:()=>fields.setTag_,
      init:()=>target,initWithFrame_:v=>{fields.frame=v;return target},
      initWithFrame_configuration_:(v,config)=>{fields.frame=v;fields.config=config;return target},
      initWithTarget_action_:(o,s)=>{target.target=o;target.action=s;return target},
      addTarget_action_forControlEvents_:(o,s,e)=>{target.target=o;target.action=s;assert.equal(e,64)},
      titleLabel:()=>ui('UILabel'),layer:()=>target,bounds:()=>[0,0,390,844],safeAreaInsets:()=>[55,0,34,0],
      addSubview_(o){o.parent=target;children.push(o)},
      subviews:()=>children.slice(),superview:()=>target.parent,
      removeFromSuperview(){const p=target.parent;if(p)p.children.splice(p.children.indexOf(target),1);target.parent=null},
      addGestureRecognizer_:o=>gestures.push(o),removeGestureRecognizer_:o=>gestures.splice(gestures.indexOf(o),1),
      state:()=>kind==='UITapGestureRecognizer'?3:1,
      loadHTMLString_baseURL_:(html,url)=>{assert.equal(url,null);fields.html=html}
    },{get(t,k){if(typeof k==='string' && k.startsWith('set'))return v=>{fields[k]=v};return t[k]}})
    return target
  }
  const win=ui('UIWindow')
  const classes={
    UIApplication:{sharedApplication:()=>({applicationState:()=>state,keyWindow:()=>win})},
    UIColor:new Proxy({},{get:()=>()=>1}),UIFont:{systemFontOfSize_weight_:()=>1,systemFontOfSize_:()=>1},
    UIPasteboard:{generalPasteboard:()=>({string(){reads++;return clipboard}})},
    WKWebsiteDataStore:{nonPersistentDataStore:()=>true}
  }
  for(const name of ['Versandkopie','Antwortteile']){
    const read=n=>readFileSync(new URL('../tweaks/'+name+'/'+n,import.meta.url),'utf8')
    assert.equal(JSON.parse(read('package.json')).app,'net.whatsapp.WhatsApp')
    new Script(read('tweak.js')).runInNewContext({
      cls:k=>classes[k]||{alloc:()=>ui(k)},
      hook(k,s,f){assert(!hooks[k]);hooks[k]=f;return true},
      every:(s,fn)=>polls.push(fn),onSwitch:fn=>toggles.push(fn),whenGone(){},log:m=>assert.fail(m)
    })
  }
  const walk=v=>[v,...v.children.flatMap(walk)]
  const tree=()=>walk(win)
  function fire(v){assert(v);hooks[v.target.kind](v.target,()=>assert.fail('wrong control'))}
  return {win,tree,send:t=>{clipboard=t},reads:()=>reads,
    gesture:i=>fire(win.gestures[i]), tap:t=>fire(tree().find(o=>o.fields.setTitle_forState_===t)),
    text:()=>tree().map(v=>v.fields.setText_).filter(Boolean),
    switch:on=>toggles.forEach(f=>f(on)),background:()=>{state=2;polls.forEach(f=>f())}}
}
test('WhatsApp tools share a window but use distinct controls and gestures',()=>{
 const a=fixture()
 assert.equal(a.win.gestures.length,2)
 assert.equal(a.win.gestures[0].fields.setNumberOfTapsRequired_,2)
 for(const g of a.win.gestures)assert.equal(g.fields.setNumberOfTouchesRequired_,2)
 a.gesture(0)
 const v=a.tree().find(o=>o.kind==='WKWebView')
 assert(v.fields.html.includes("connect-src 'none'"))
 assert.equal(v.fields.config.fields.setWebsiteDataStore_,true)
 assert.equal(a.reads(),0)
 a.tap('Schließen');assert.equal(a.win.children.length,0)
 a.switch(false);assert.equal(a.win.gestures.length,0)
 a.switch(true);assert.equal(a.win.gestures.length,2)
})
test('clipboard requires an explicit tap, no send, check off, collapse and discard in background',()=>{
 const a=fixture()
 a.send('Wann? Wo?\nWann?')
 a.gesture(1)
 assert.equal(a.reads(),0)
 a.tap('Fragen einsetzen')
 assert.equal(a.reads(),1)
 assert.deepEqual(a.text(),['Wann?'])
 a.tap('Abhaken');assert.deepEqual(a.text(),['Wo?'])
 a.tap('−');a.tap('1 offen');assert.deepEqual(a.text(),['Wo?'])
 a.background();assert.equal(a.win.children.length,0)
})
test('ten-question limit and separate clearing',()=>{
 const a=fixture()
 a.gesture(1);a.send(Array.from({length:11},(_,n)=>n+'?').join(' '));a.tap('Fragen einsetzen')
 assert(a.text()[0].includes('Maximal'))
 a.tap('×');assert.equal(a.win.children.length,0)
})
