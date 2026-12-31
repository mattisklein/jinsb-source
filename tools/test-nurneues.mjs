import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { Script } from 'node:vm'
const read=f=>readFileSync(new URL('../tweaks/NurNeues/'+f,import.meta.url),'utf8')
const script=new Script(read('tweak.js'),{filename:'NurNeues/tweak.js'})
const bundle='com.atebits.Tweetie2'
function setup({id=bundle,identifier='homeTimeline',kind='UITableView',header=false}={}) {
  let on,tick,callback,windowState=0,modal=false,refreshing=false,dragging=false,offset=0
  const hooks=[],jumps=[],reads=[],headers=[]
  const color={}
  function ui(kind,fields={}) {
    const f={frame:[0,0,390,844],...fields},children=[]
    const obj=new Proxy({
      kind,f,children,layer:()=>obj,
      initWithFrame_:rect=>{f.frame=rect;return obj},initWithActivityIndicatorStyle_:()=>obj,
      addSubview_(v){v.removeFromSuperview();children.push(v);v.parent=obj},superview:()=>obj.parent,
      subviews:()=>children.slice(),removeFromSuperview(){if(obj.parent)obj.parent.children.splice(obj.parent.children.indexOf(obj),1);obj.parent=null},
      addTarget_action_forControlEvents_(v,a,e){assert.equal(e,64);obj.target=v},
      isKindOfClass_:c=>kind===c.kind,isEqual_:v=>v===obj,tag:()=>f.tag,
      bounds:()=>f.frame,window:()=>win,windowLevel:()=>0,isHidden:()=>!!f.hidden,alpha:()=>1,
      text:()=>f.text,currentTitle:()=>f.title,accessibilityLabel:()=>{reads.push(f.label);return f.label},
      accessibilityIdentifier:()=>f.id,accessibilityTraits:()=>f.selected?2:0,
      convertRect_toView_:()=>f.frame,contentOffset:()=>[0,offset],contentSize:()=>[390,3400],
      adjustedContentInset:()=>[0,0,0,0],refreshControl:()=>({isRefreshing:()=>refreshing}),
      isDragging:()=>dragging,isDecelerating:()=>false,visibleCells:()=>children.slice(),
      safeAreaInsets:()=>[50,0,34,0],rootViewController:()=>({presentedViewController:()=>modal}),
      setContentOffset_animated_:(v,a)=>jumps.push([v[1],a])
    },{get(t,k){if(typeof k==='string' && /^set[A-Z][a-zA-Z]*_$/.test(k)) return value=>{f[k[3].toLowerCase()+k.slice(4,-1)]=value};return t[k]}})
    return obj
  }
  const win=ui('UIWindow'),list=ui(kind,{frame:[0,100,390,710],id:identifier})
  win.addSubview_(list)
  if(header)for(const [i,t] of ['Für dich','Folge ich'].entries()){
    const item=ui('UILabel',{text:t,frame:[35+i*150,53,110,33],selected:i===0})
    headers.push(item);win.addSubview_(item)
  }
  function cells(...items){
    for(const c of list.children.slice())c.removeFromSuperview()
    items.forEach((v,i)=>list.addSubview_(ui('Cell',{frame:[0,100+i*170,390,170],...(typeof v==='string'?{id:'tweet-'+v.padStart(8,'1')}:v)})))
  }
  cells('1','2','3')
  const classes={
    NSBundle:{mainBundle:()=>({bundleIdentifier:()=>id})},
    UIApplication:{sharedApplication:()=>({applicationState:()=>windowState,keyWindow:()=>win})},
    UIColor:new Proxy({},{get:()=>()=>color}),UIFont:{systemFontOfSize_weight_:()=>null}
  }
  script.runInNewContext({
    cls:k=>classes[k]||{kind:k,alloc:()=>ui(k)},onSwitch:fn=>on=fn,
    views:k=>k===kind?[list]:k==='UILabel'?headers:[],
    hook:(c,s,fn)=>{hooks.push(c+'.'+s);callback=fn;return true},
    every:(s,fn)=>tick=fn,whenGone(){}
  })
  const walk=v=>[v,...v.children.flatMap(walk)],find=name=>walk(win).find(v=>v.f.text===name)
  return {win,list,headers,reads,find,on,tick,hooks,jumps,callback,cells,ui,
    refresh:()=>{refreshing=true;tick();refreshing=false},
    pull:()=>{dragging=true;offset=-75;tick();dragging=false;offset=0},
    scroll:n=>{offset=n;tick()},background:()=>{windowState=2;tick()},
    modal:()=>{modal=true;tick()},jump:()=>callback(find('Zur Grenze').parent.target,()=>assert.fail('wrong target'))}
}

test('X only and independent target, no marker on non-home or private lists',()=>{
  const p=JSON.parse(read('package.json'))
  assert.equal(p.app,bundle);assert.equal(p.id,'io.github.mattisklein.nurneues')
  assert.deepEqual(setup({id:'other'}).hooks,[])
  const a=setup({identifier:'messages',header:true})
  assert.deepEqual(a.hooks,['UIActivityIndicatorView.startAnimating'])
  a.cells({label:'private'});a.tick()
  assert.deepEqual(a.reads,[])
  a.refresh();a.cells('9','1','2');a.tick()
  assert.equal(a.find('Letzter Stand'),undefined)
  let calls=0;a.callback({tag:()=>592},()=>calls++)
  assert.equal(calls,1)
})

test('refresh automatically marks the previously visible first post, then jump uses a measured position',()=>{
  const a=setup()
  a.refresh();a.cells('7','8','1');a.tick()
  assert.equal(a.find('Letzter Stand').parent.parent,a.list.children[2])
  a.cells('9','7','8');a.tick()
  assert.equal(a.find('Letzter Stand'),undefined)
  a.jump()
  assert.deepEqual(a.jumps,[[340,true]])
  a.on(false)
  assert.equal(a.find('Zur Grenze'),undefined)
  a.on(true);a.tick()
  assert.equal(a.find('Letzter Stand'),undefined)
})

test('pull on a collection feed stores the boundary even when initially offscreen',()=>{
  const a=setup({kind:'UICollectionView',identifier:'',header:true})
  a.pull();a.cells('8','7','6');a.tick()
  assert.equal(a.find('Zur Grenze'),undefined)
  a.cells('3','1','5');a.scroll(750)
  assert.equal(a.find('Letzter Stand').parent.parent,a.list.children[1])
  a.headers[0].f.selected=false;a.headers[1].f.selected=true;a.tick()
  assert.equal(a.find('Letzter Stand'),undefined)
})
test('new rows prepended at rest are detected, but ordinary scrolling, a modal and a disabled tweak are not feeds',()=>{
  const a=setup()
  a.cells('9','1','2');a.tick()
  assert.ok(a.find('Letzter Stand'))
  a.modal();assert.equal(a.find('Letzter Stand'),undefined)
  const b=setup()
  b.cells('9','1','2');b.scroll(520)
  assert.equal(b.find('Letzter Stand'),undefined)
  b.cells('8','9','1');b.scroll(0)
  assert.equal(b.find('Letzter Stand'),undefined)
})
test('visible grouped labels tolerate changed time and counts, duplicate matches are not marked',()=>{
  const a=setup()
  const label=t=>({label:'Demo @demo · '+t+' · Das ist ein langer Beitrag 5 Likes'})
  a.cells(label('8 min'),'4');a.tick();a.refresh()
  a.cells('7',label('9 min'));a.tick()
  assert.ok(a.find('Letzter Stand'))
  a.cells('7',label('9 min'),label('9 min'));a.tick()
  assert.equal(a.find('Letzter Stand'),undefined)
  a.background();assert.equal(a.find('Zur Grenze'),undefined)
})

test('expanded Linkstapel hides the marker and suspends timeline inspection until collapse',()=>{
  const a=setup()
  a.refresh();a.cells('7','1');a.tick()
  assert.ok(a.find('Letzter Stand'))
  const panel=a.ui('UIView',{tag:17379001})
  a.win.addSubview_(panel);a.tick()
  assert.equal(a.find('Letzter Stand'),undefined)
  const count=a.reads.length
  a.cells({label:'covered cell'});a.tick()
  assert.equal(a.reads.length,count)
  panel.f.tag=0;a.cells('7','1');a.tick()
  assert.ok(a.find('Letzter Stand'))
})
