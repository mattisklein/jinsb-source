import assert from 'node:assert/strict';
import test from 'node:test';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';

const source = readFileSync(new URL('../tweaks/Zeitwerk/tweak.js',import.meta.url),'utf8')
  .split('// BEGIN NOTICES')[1].split('// END NOTICES')[0];

function fixture(){
  const prefs={}, registered=[], roots=[], extras=[], logs=[];
  let forbidden=0, fail=false;
  const guard=()=>{forbidden++; throw Error('private data')};
  const object={
    respondsToSelector_(s){return typeof this[s]==='function'},
    call(s){return this[s]()},
    isEqual_(v){return this===v}
  };
  const time=(h,m,s=0)=>new Date(2024,10,20,h,m,s).getTime()/1000;
  const ns=t=>t==null ? null : {...object,timeIntervalSince1970:()=>t};
  function view(type,frame,parent=null){
    const v={...object,type,pos:[...frame],children:[],parent:null,hidden:false,opacity:1,layout:0,align:0,
      classForCoder:()=>({description:()=>type}),
      isKindOfClass_:c=>c===Label && /Label$/.test(type),
      isHidden(){return this.hidden},alpha(){return this.opacity},clipsToBounds:()=>true,
      setHidden_(b){this.hidden=b},setAlpha_(a){this.opacity=a},
      frame(){return [...this.pos]},setFrame_(r){this.pos=[...r]},
      bounds(){return [0,0,this.pos[2],this.pos[3]]},
      setNeedsLayout(){this.layout++}, superview(){return this.parent},
      subviews(){return [...this.children]},
      addSubview_(c){c.removeFromSuperview(); c.parent=this; this.children.push(c)},
      removeFromSuperview(){if (this.parent) this.parent.children=this.parent.children.filter(c=>c!==this);this.parent=null},
      convertRect_toView_([x,y,w,h],host){for(let current=this;current!==host;current=current.parent){x+=current.pos[0];y+=current.pos[1]} return [x,y,w,h]},
      window(){return this===win?win:this.parent?.window() || null},
      intrinsicContentSize(){return [this.length??this.pos[2],16]},
      font:()=>13,textColor:()=>'gray',textAlignment(){return this.align},effectiveUserInterfaceLayoutDirection(){return 0},
      text:guard, attributedText:guard,accessibilityLabel:guard,accessibilityValue:guard,notificationRequest:guard,
      setText_:guard,setFont_:guard,setTextColor_:guard
    };
    if (parent) parent.addSubview_(v);
    return v;
  }
  const win=view('UIWindow',[0,0,390,844]);
  const Label={alloc:()=>({initWithFrame_:r=>{
    const v=view('UILabel',r);
    Object.assign(v,{
      setText_(s){this.value=s;this.length=s.length*7},
      setUserInteractionEnabled_(b){this.enabled=b},setIsAccessibilityElement_(b){this.accessible=b},
      setFont_(f){this.f=f},setTextColor_(c){this.color=c}
    });
    extras.push(v);
    return v;
  }})};
  function row({y=100,x=312,t=time(8,3,7),header='NCNotificationSeamlessContentView',type='BSUIRelativeDateLabel',card=true}={}){
    const top=card?view('NCNotificationShortLookView',[10,y,360,90],win):win;
    const host=view(header,[0,card?0:y,360,90],top);
    const title=view('UILabel',[12,8,105,18],host);
    const body=view('UILabel',[12,30,340,36],host);
    const date=view(type,[x,8,36,18],host);
    Object.assign(host,{timestamp:t,date(){return ns(this.timestamp)},dateLabel:()=>date});
    roots.push(host,date);
    return {top,host,title,body,date};
  }
  const module=vm.runInNewContext(source+'\ncreateNoticeTimes()',{
    cls:t=>t==='UILabel'?Label:t,
    views:t=>{if(fail) throw Error('unavailable');return roots.filter(v=>v.type===t)},
    log:s=>logs.push(s),pref:k=>prefs[k],
    whenGone:(v,s,a)=>registered.push([v,s,a])
  });
  const active=()=>extras.filter(v=>v.parent&&!v.hidden);
  return {...module,win,row,prefs,active,extras,registered,logs,time,ns,
    fail:()=>{fail=true},checkPrivacy:()=>assert.equal(forbidden,0)};
}

test('date metadata only, local clock, preferences and precise time on reuse',()=>{
  const f=fixture(),{date,host}=f.row({x:190});
  f.refresh();
  const [label]=f.active();
  assert.equal(label.value,'• 08:03');
  assert.equal(label.pos[0],230);
  assert.equal(label.f,13);assert.equal(label.color,'gray');
  assert.equal(label.enabled,false);assert.equal(label.accessible,false);
  assert.equal(date.pos[0],190);
  f.prefs.noticeSeconds=true;f.prefs.noticeStyle='Strich';f.refresh();
  assert.equal(label.value,'– 08:03:07');
  f.prefs.noticeStyle='Klammern';host.timestamp=f.time(0,0,1);f.refresh();
  assert.equal(label.value,'(00:00:01)');
  f.prefs.noticeStyle=1;f.prefs.noticeSeconds=false;f.refresh();
  assert.equal(label.value,'– 00:00');
  f.prefs.noticeTime=false;f.refresh();
  assert.equal(label.value,'');assert.equal(label.parent,null);
  f.prefs.noticeTime=true;f.refresh();assert.equal(f.active().length,1);
  f.checkPrivacy();
});
test('right edge, native relayout, repeated refresh and complete removal',()=>{
  const f=fixture(),{host,date}=f.row(), before=date.frame();
  f.refresh(); const moved=date.frame();
  assert(moved[0]<before[0]);
  for(let i=0;i<20;i++) f.refresh();
  assert.deepEqual(date.frame(),moved);assert.equal(f.extras.length,1);
  const [extra]=f.active();
  assert.equal(extra.pos[0]+extra.pos[2],before[0]+before[2]);
  assert.equal(f.registered.length,3);
  assert(f.registered.some(([who,sel])=>who===host && sel==='setNeedsLayout'));
  assert(f.registered.some(([who,sel])=>who===extra && sel==='removeFromSuperview'));
  date.setFrame_([305,8,44,18]);date.length=44;f.refresh();
  assert(date.pos[0]<305);
  f.clear();f.clear();
  assert.deepEqual(date.frame(),[305,8,44,18]);assert.equal(f.active().length,0);
  assert.equal(host.layout,1);
  assert.equal(extra.parent,null);assert.equal(extra.value,'');
  f.refresh();date.setFrame_([187,8,44,18]);f.clear();
  assert.equal(date.pos[0],187);f.checkPrivacy();
});
test('no calculated times, no future, malformed, missing, inconsistent or all-day values',()=>{
  const f=fixture(),{host,date,top}=f.row();
  for(const t of [NaN,Infinity,-1,0,null,'12345',Date.now()/1000+1000]) {
    host.timestamp=t;f.refresh(); assert.equal(f.active().length,0);
  }
  host.timestamp=null;date.timeZoneRelativeStartDate=()=>f.ns(f.time(13,57));f.refresh();
  assert.equal(f.active().length,0);
  delete host.date;f.refresh();
  assert.equal(f.active()[0].value,'• 13:57');
  top.date=()=>f.ns(f.time(13,58));f.refresh();assert.equal(f.active().length,0);
  delete date.timeZoneRelativeStartDate;f.refresh();assert.equal(f.active()[0].value,'• 13:58');
  host.isDateAllDay=()=>true;f.refresh();assert.equal(f.active().length,0);f.checkPrivacy();
});
test('wide labels use available space, no duplicate cleanup callbacks after relayout',()=>{
  const f=fixture(),{date}=f.row();
  date.align=2;date.length=36;date.setFrame_([145,8,207,18]);
  const original=date.frame();
  for(let n=0;n<10;n++){
    date.setFrame_(original);f.refresh();
    assert.equal(f.active().length,1);
    const [label]=f.active();
    assert.equal(label.pos[0]+label.pos[2],352);
    assert.equal(date.pos[0],145);
    assert.equal(date.pos[0]+date.pos[2]+4,label.pos[0]);
  }
  assert.equal(f.registered.length,3);
  f.clear();assert.deepEqual(date.frame(),original);
  date.align=0;f.refresh();assert.equal(f.active()[0].pos[0],186);
  assert.deepEqual(date.frame(),original);
  f.checkPrivacy();
});
test('multiple visible cards, detached, hidden and clipped headers, geometry of neighbours',()=>{
  const f=fixture(),a=f.row(),b=f.row({y:220,t:f.time(13,8)}),c=f.row({y:850});
  f.refresh();assert.deepEqual(f.active().map(v=>v.value),['• 08:03','• 13:08']);
  a.top.hidden=true; b.title.pos[2]=295;f.refresh();
  assert.equal(f.active().length,0);assert.equal(a.date.pos[0],312);assert.equal(b.date.pos[0],312);
  b.title.length=85;b.title.align=0;f.refresh();assert.equal(f.active().length,1);
  b.title.align=2;f.refresh();assert.equal(f.active().length,0);
  a.top.hidden=false;b.title.pos[2]=105;f.refresh();assert.equal(f.active().length,2);
  a.date.removeFromSuperview();b.host.removeFromSuperview();c.top.pos[1]=830;f.refresh();
  assert.equal(f.active().length,0);
  assert(f.extras.every(v=>!v.parent && !v.value));f.checkPrivacy();
});
test('only recognised notification date headers, including a dateLabel of ordinary UILabel type',()=>{
  const f=fixture();
  f.row({header:'CalendarHeader',card:false});
  f.row({header:'PLPlatterHeaderContentView',card:false});
  const native=f.row({y:200,type:'UILabel'});
  const legacy=f.row({y:320,header:'PLPlatterHeaderContentView',t:f.time(23,59)});
  delete legacy.host.dateLabel;
  f.refresh();assert.deepEqual(f.active().map(l=>l.value),['• 08:03','• 23:59']);
  native.host.dateLabel=()=>null;legacy.date.hidden=true;f.refresh();
  assert.equal(f.active().length,0);f.checkPrivacy();
});
test('loss of UI access rolls back edits and logs no device details',()=>{
  const f=fixture(),r=f.row();
  f.refresh();assert.equal(f.active().length,1);
  f.fail();f.refresh();f.refresh();assert.equal(f.active().length,0);
  assert.equal(r.date.pos[0],312);assert.equal(f.logs.length,1);f.checkPrivacy();
});
