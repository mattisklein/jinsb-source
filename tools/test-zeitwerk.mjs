import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { Script } from 'node:vm'

const read = f=>readFileSync(new URL('../tweaks/Zeitwerk/'+f,import.meta.url),'utf8')
const source = read('tweak.js'), script = new Script(source)
const meta = JSON.parse(read('package.json'))

function setup(opts={}) {
  const settings = {...opts.prefs}
  const actions=[], pending=[], logs=[], queries=[], cleanup=[]
  const status = {awake:true, locked:true, cover:false, monitoring:!!opts.monitored,
    percent:opts.percent===undefined ? 76 : opts.percent, level:opts.level ?? 0.4,
    now:new Date(2026,11,31,23,59,58,150).getTime()}
  const globals = {}
  function object(methods) {
    return Object.assign({
      isEqual_(v){return this===v},
      respondsToSelector_(s){return typeof this[s.replaceAll(':','_')]==='function'},
      call(s,...args){return this[s.replaceAll(':','_')](...args)}
    },methods)
  }
  function view(type,frame=[0,0,1,1],host=null) {
    const data={type,frame,hidden:false,alpha:1}, children=[]
    const v=object({
      data,children,layer:()=>v,subviews:()=>children.slice(),
      classForCoder:()=>object({description:()=>data.type}),initWithFrame_:r=>{data.frame=r;return v},
      bounds:()=>[0,0,...data.frame.slice(2)],frame:()=>data.frame.slice(),
      clipsToBounds:()=>!!data.clipsToBounds,safeAreaInsets:()=>[59,0,34,0],isHidden:()=>data.hidden,alpha:()=>data.alpha,
      window:()=>type==='window'?v:v.parent?.window() || null,superview:()=>v.parent || null,
      isDescendantOfView_(ancestor){return this===ancestor || !!this.parent?.isDescendantOfView_(ancestor)},
      addSubview_(c){
        if(status.reject && v===hostView && c.data.type==='UIView')return
        c.removeFromSuperview(); c.parent=v; children.push(c)
      },
      removeFromSuperview(){if(v.parent)v.parent.children.splice(v.parent.children.indexOf(v),1);v.parent=null},
      convertRect_toView_([x,y,w,h],dest) {
        const xy = u=>{let a=0,b=0; for(;u;u=u.parent){a+=u.data.frame[0];b+=u.data.frame[1]} return [a,b]}
        const [a,b]=xy(v),[c,d]=xy(dest)
        return [x+a-c,y+b-d,w,h]
      },
      font:()=>data.font
    })
    for(const key of ['userInteractionEnabled','adjustsFontSizeToFitWidth','minimumScaleFactor','numberOfLines',
      'cornerRadius','clipsToBounds','backgroundColor','effect','alpha','frame','hidden','text','font','textColor',
      'textAlignment','shadowColor','shadowOffset']) {
      v['set'+key[0].toUpperCase()+key.slice(1)+'_']=value=>{
        if(status.broken && key==='font') throw Error('unavailable')
        if(type==='nativeTime' && key==='hidden')actions.push('native:'+!!value)
        if(type==='UILabel' && key==='text')actions.push('label:'+value)
        data[key]=value
      }
    }
    if(host)host.addSubview_(v)
    return v
  }
  const win=view('window',[0,0,402,874])
  const hostType=opts.modern?'CSProminentDisplayView':'SBFLockScreenDateView'
  const hostView=view(hostType,[10,60,382,430])
  win.addSubview_(hostView)
  const clock=view('nativeTime',[36,60,310,opts.modern?268:120],hostView)
  clock.data.hidden=!!opts.hidden
  const date=opts.noDate ? null : view('nativeDate',[40,31,302,26],hostView)
  const widgets=view('widgets',[20,202,330,62],hostView)
  if(!opts.fallback)hostView.timeView=()=>clock
  if(date && !opts.vibrancy)hostView[opts.modern?'subtitleView':'dateSubtitleView']=()=>date
  if (opts.vibrancy) {
    hostView.data.frame=[0,0,402,874]
    clock.data.frame=[0,89,402,324]
    const branch=view('BSVibrancyEffectView',[30,77,342,36],hostView)
    const container=view('UIView',[0,0,342,36],branch)
    branch.data.alpha=0
    date.data.type='CSProminentSubtitleDateView'
    date.data.frame=[0,0,342,36];container.addSubview_(date)
  }
  hostView.usesEditingLayout=()=>!!status.editing
  const singleton=fields=>object({sharedInstance:()=>object(fields)})
  const phone=object({isBatteryMonitoringEnabled:()=>status.monitoring,setBatteryMonitoringEnabled_:b=>{status.monitoring=b},
    batteryLevel:()=>status.level,batteryState:()=>2})
  const makeFont=(size,name,weight)=>object({name,size,weight,lineHeight:()=>size*1.16})
  const types={
    UIDevice:object({currentDevice:()=>phone}),
    SBLockScreenManager:singleton({isUILocked:()=>status.locked}),
    SBCoverSheetPresentationManager:singleton({isPresented:()=>status.cover,isTransitioning:()=>false}),
    SBBacklightController:singleton({screenIsOn:()=>status.awake}),
    SBUIController:singleton({batteryCapacityAsPercentage:()=>status.percent,isOnAC:()=>false}),
    UIFont:object({systemFontOfSize_weight_:(s,w)=>makeFont(s,'System',w),
      monospacedDigitSystemFontOfSize_weight_:(s,w)=>makeFont(s,'Digits',w),
      monospacedSystemFontOfSize_weight_:(s,w)=>makeFont(s,'Mono',w),
      fontWithName_size_:(name,s)=>name==='Missing'?null:makeFont(s,name)}),
    UIColor:object({colorWithRed_green_blue_alpha_:(...a)=>a,clearColor:()=>[0,0,0,0]}),
    UIGlassEffect:opts.noGlass ? null : object({effectWithStyle_:style=>({style})})
  }
  script.runInNewContext({
    device:{duo:false,model:'iPhone'},pref:k=>settings[k],log:m=>logs.push(m),
    Date:class extends Date { constructor(...args){super(...(args.length?args:[status.now]))} static now(){return status.now} },
    cls:k=>k in types?types[k]:{alloc:()=>view(k)},
    views:k=>{queries.push(k);return k===hostType?[hostView]:k==='CSProminentTimeView'?[clock]:[]},
    whenGone:(...a)=>cleanup.push(a), after:(delay,fn)=>pending.push({delay,fn}),
    hook:(k,s,fn)=>{globals.move=fn;return true}, onSwitch:f=>globals.switch=f,onPrefs:f=>globals.prefs=f
  })
  const walk=v=>[v,...v.children.flatMap(walk)]
  const items=type=>walk(win).filter(v=>v.data.type===type)
  const labels=()=>items('UILabel').filter(v=>!v.data.hidden).map(v=>v.data)
  const tick=(ms=1500)=>{status.now+=ms;for(const t of pending.splice(0))t.fn()}
  return {status,settings,win,hostView,clock,date,widgets,labels,items,tick,queries,logs,cleanup,actions,pending,
    change:o=>{Object.assign(settings,o);globals.prefs()},enable:globals.switch,move:()=>globals.move(hostView,()=>actions.push('original'))}
}

test('schema tracks the published options including choice indices and numeric ranges',()=>{
  const body=source.split('const schema = ')[1].split('};')[0]+'}'
  const schema=new Function('return ('+body+')')()
  for (const pref of meta.prefs.filter(p=>p.key && !['noticeStyle','noticeSeconds'].includes(p.key))) {
    const expected=pref.kind==='slider'?[pref.default,pref.min,pref.max]:pref.options || pref.default
    assert.deepEqual(schema[pref.key],expected)
    if(pref.options)assert.equal(pref.key==='weight'?'Halbfett':schema[pref.key][0],pref.default)
  }
})

test('mount only after layout, noninteractive labels, unchanged native text and widget stack',()=>{
  const a=setup()
  assert.deepEqual(a.logs,['Dawn: Eigene Datumszeile aktiv.'])
  assert.deepEqual(a.labels().map(v=>v.text),['23:59','Donnerstag, 31. Dezember','76 %'])
  assert(a.actions.indexOf('label:23:59')<a.actions.indexOf('native:true'))
  assert(a.clock.data.hidden && a.date.data.hidden && !a.widgets.data.hidden)
  assert(a.items('UIView').every(v=>v.data.userInteractionEnabled===false))
  assert(a.labels().every(v=>v.userInteractionEnabled===false))
  assert.equal(a.clock.data.text,undefined)
  assert.equal(a.labels()[0].font.weight,0.3)
  assert.equal(a.labels()[0].frame[0],30)
  assert.deepEqual([...a.items('UIView')[0].data.frame],[-10,-60,402,874])
  a.tick(1100);assert.equal(a.actions.filter(s=>s.startsWith('label:')).length,3)
  a.tick(1500)
  assert.deepEqual(a.labels().map(v=>v.text),['00:00','Freitag, 1. Januar','76 %'])
  assert(a.cleanup.some(([v,method,n])=>v===a.clock && method==='setHidden:' && n===0))
  assert(a.cleanup.some(([,method])=>method==='removeFromSuperview'))
  a.enable(false);a.tick()
  assert(!a.clock.data.hidden && !a.date.data.hidden && !a.widgets.data.hidden)
  assert.equal(a.items('UIView').length,0);assert.equal(a.pending.length,0)
})

test('preferences, fallback fonts, native glass and detached screen transitions',()=>{
  const a=setup({fallback:true,prefs:{seconds:true,face:2,panel:'Glas',battery:'Segmente'}})
  assert.equal(a.labels()[0].font.name,'Mono')
  assert.equal(a.labels()[0].text,'23:59:58')
  assert.equal(a.items('UIVisualEffectView')[0].data.effect.style,0)
  assert.equal(a.pending[0].delay,0.86)
  a.tick(920);assert.equal(a.labels()[0].text,'23:59:59')
  a.change({face:'Didot',datePosition:'Apple',align:2})
  assert.equal(a.labels()[0].textAlignment,2)
  assert.equal(a.labels()[0].font.name,'Didot')
  assert(!a.date.data.hidden)
  a.change({face:'Eigene',postscript:'Missing',panel:'Hell'})
  assert.equal(a.labels()[0].font.name,'Digits')
  assert(a.items('UIVisualEffectView')[0].data.hidden)
  a.status.awake=false;a.tick()
  assert.equal(a.labels().length,0);assert(!a.clock.data.hidden)
  a.status.awake=true;a.tick()
  assert.equal(a.labels().length,2)
  a.hostView.removeFromSuperview();a.move();a.tick()
  assert(a.actions.includes('original'));assert(!a.clock.data.hidden)
  a.win.addSubview_(a.hostView);a.tick()
  assert(a.clock.data.hidden)
  a.status.locked=false;a.tick()
  assert(!a.clock.data.hidden);assert.equal(a.labels().length,0)
  a.status.cover=true;a.tick()
  assert(a.clock.data.hidden)
  a.win.data.frame=[0,0,874,402];a.tick()
  assert(!a.clock.data.hidden)
})

test('missing date, native-only clock, inaccessible measurement and notification-only mode',()=>{
  const a=setup({noDate:true,noGlass:true,percent:null,level:-1,prefs:{panel:'Glas'}})
  assert.deepEqual(a.labels().map(v=>v.text),['23:59'])
  assert(a.status.monitoring)
  a.status.level=0.823;a.tick(2600)
  assert.equal(a.labels()[1].text,'↯ 82 %')
  a.queries.length=0
  a.change({custom:false})
  assert(!a.clock.data.hidden);assert(!a.status.monitoring)
  assert(a.queries.includes('NCNotificationSeamlessContentView'))
  assert(!a.queries.includes('SBFLockScreenDateView'))
  a.change({noticeTime:false});a.tick()
  assert.equal(a.pending.length,0)
  const b=setup({percent:null,monitored:true})
  b.enable(false)
  assert(b.status.monitoring)
  const c=setup({hidden:true})
  assert(c.clock.data.hidden && !c.date.data.hidden)
  assert.equal(c.labels().length,0)
})

test('failed native draws and failed attachment restore both originals',()=>{
  const a=setup()
  a.status.broken=true;a.change({face:'Georgia'})
  assert.equal(a.labels().length,0)
  assert(!a.clock.data.hidden && !a.date.data.hidden)
  a.status.broken=false;a.status.reject=true;a.tick()
  assert(!a.clock.data.hidden && !a.date.data.hidden)
  assert.equal(a.logs.filter(x=>x.includes('nicht unterstützt')).length,1)
  a.status.reject=false;a.tick()
  assert.equal(a.labels().length,3)
  a.enable(false);a.enable(true);a.tick()
  assert.equal(a.labels().length,3)
  assert.equal(a.pending.length,1)
})

test('a clipping ancestor never leaves the user without the system clock',()=>{
  const a=setup()
  a.hostView.data.clipsToBounds=true
  a.tick()
  assert(a.clock.data.hidden)
  a.hostView.data.frame[3]=90
  a.tick()
  assert(!a.clock.data.hidden && !a.date.data.hidden)
  assert.equal(a.labels().length,0)
  a.hostView.data.frame[3]=430
  a.tick()
  assert(a.clock.data.hidden && a.labels().length===3)
})

test('modern prominent display, unmodified custom values and no clock in the editor',()=>{
  const a=setup({modern:true,prefs:{design:'Dawn',align:'Rechts',caption:'Eigene Zeile'}})
  const [time,date]=a.labels()
  assert(time.textAlignment===0 && date.textAlignment===0)
  assert.equal(time.frame[0],32);assert.equal(date.frame[0],32)
  assert.equal(time.font.size,122)
  assert.equal(date.text,'Donnerstag, 31. Dezember')
  assert(date.frame[1]<120 && time.frame[1]<170)
  assert(a.date.data.hidden)
  assert.equal(a.labels().length,2)
  assert(a.items('UIView').some(v=>v.data.frame[2]===152 && v.data.frame[3]===4))
  a.change({design:'Eigene Werte'})
  assert.equal(a.labels()[0].textAlignment,2)
  assert.equal(a.labels()[1].text,'Donnerstag, 31. Dezember · Eigene Zeile')
  a.status.editing=true;a.tick()
  assert(!a.clock.data.hidden && !a.date.data.hidden)
  a.status.editing=false;a.tick()
  assert(a.date.data.hidden && a.clock.data.hidden)
})

test('stretched iOS 27 time and separate vibrancy date branch, no subtitle getter',()=>{
  const a=setup({modern:true,vibrancy:true,prefs:{design:'Dawn'}})
  const [time,date]=a.labels()
  assert.equal(date.text,'Donnerstag, 31. Dezember')
  assert(a.date.data.hidden && a.clock.data.hidden)
  assert(!a.date.parent.data.hidden && !a.date.parent.parent.data.hidden)
  assert.equal(time.frame[0],date.frame[0])
  assert(time.frame[1]>date.frame[1] && date.frame[1]>72)
  const meter=a.items('UIView').find(v=>v.data.frame[2]===152)
  assert(meter.data.frame[1]<265)
  a.tick(1100)
  assert.equal(a.labels().length,2)
  a.change({design:'Eigene Werte',datePosition:'Apple'})
  assert(!a.date.data.hidden && a.clock.data.hidden)
  a.enable(false)
  assert(!a.date.data.hidden && !a.clock.data.hidden)
})
