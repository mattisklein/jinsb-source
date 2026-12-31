// Detailstopp · adjust only an unambiguous, stationary, visible video scrubber.
// No player objects, media access, background tasks or synthetic touch events.
(() => {
  'use strict';
  if (cls('NSBundle').mainBundle().bundleIdentifier()!=='com.zhiliaoapp.musically') return;
  const app=cls('UIApplication').sharedApplication();
  const color=cls('UIColor'), font=cls('UIFont'), white=color.whiteColor();
  const mint=color.systemMintColor(), black=color.blackColor();
  const action='updateCurrentPageDisplay', bindings=new Map();
  const same=(a,b)=>a && b && a.isEqual_(b);
  const clamp=(n,lo,hi)=>Math.max(lo,Math.min(hi,n));
  const title=s=>typeof s==='string'?s.trim():'';
  const event=4096; // UIControlEventValueChanged
  const slider=cls('UISlider'), control=cls('UIControl');
  let root=null, win=null, geometry='', active=true, expanded=false, serial=17361000;
  let hint=null, header=null, rail=null, fill=null, width=0, current=null, previous=null, drag=null, stable=0;
  function host() {
    if (!active || app.applicationState()!==0) return null;
    const w=app.keyWindow() || (app.windows()||[]).find(v=>v.isKeyWindow());
    if (!w || w.isHidden() || w.windowLevel()!==0 || w.rootViewController().presentedViewController()) return null;
    return w;
  }
  function visible(v) {
    if (!v || !same(win,v.window())) return false;
    for (let p=v,n=0;p && n<28;p=p.superview(),n++) {
      if (same(p,root) || p.isHidden() || p.alpha()<0.1 || !p.isUserInteractionEnabled()) return false;
      if (same(p,win)) return true;
    }
    return false;
  }
  // Accept a percentage or an elapsed / total time pair. Never infer a scale
  // from a raw accessibility number, which might represent speed or volume.
  function progress(value) {
    const s=title(value);
    const m=/^(\d{1,3}(?:[.,]\d+)?)\s*%$/.exec(s);
    if (m) {
      const n=Number(m[1].replace(',','.'));
      return n<=100?n/100:null;
    }
    const parts=s.split(/\s*(?:\/|\bof\b|\bvon\b)\s*/i);
    if (parts.length!==2) return null;
    const values=parts.map(part=>{
      const match=/^(?:(\d{1,2}):)?([0-5]?\d):([0-5]\d)$/.exec(part);
      return match?Number(match[1]||0)*3600+Number(match[2])*60+Number(match[3]):NaN;
    });
    return values[1]>0 && values[0]<=values[1]?values[0]/values[1]:null;
  }
  function position(v) {
    if (!visible(v)) return null;
    const [, ,w,h]=win.bounds();
    const [x,y,a,b]=v.convertRect_toView_(v.bounds(),win);
    if (!(a>=w*0.50 && b>0 && b<=90 && y>h*0.43 && x>=-1 && x+a<=w+1 && y+b<=h+1)) return null;
    if (v.isKindOfClass_(control) && (!v.isEnabled() || v.isTracking())) return null;
    const name=(title(v.accessibilityLabel())+' '+title(v.accessibilityIdentifier())).toLowerCase();
    if (/speed|geschwindigkeit|volume|lautstärke|helligkeit|brightness|live|trim|filter|audio|sound|music|musik|ad break/.test(name)) return null;
    const key=name.replace(/[^a-zäöü]/g,'');
    const video=/(videoprogress|videoplayerprogress|videoposition|videofortschritt|videowiedergabe|videoseek|videoscrub|playbackposition|playbackprogress|playbackslider|abspielposition|wiedergabeposition|wiedergabefortschritt|videotimeline|videozeitleiste|playhead|videoslider|zeitachsedesvideos)/.test(key);
    if (!video) {
      // Generic captions alone could also be editing sliders. Require an
      // explicit elapsed / total time display for these shorter names.
      if (!/^(scrubber|seekbar|zeitachse|zeitleiste|fortschrittsbalken|progressbar)$/.test(key)) return null;
      const displayed=title(v.accessibilityValue());
      if (!displayed.includes(':') || progress(displayed)===null) return null;
    }
    if (v.isKindOfClass_(slider) && (v.allControlEvents()&event)) {
      const lo=v.minimumValue(),hi=v.maximumValue(),value=v.value();
      if (![lo,hi,value].every(Number.isFinite) || !(hi>lo && value>=lo && value<=hi)) return null;
      return {v,kind:'slider',value:(value-lo)/(hi-lo),lo,hi};
    }
    // UIKit adjustable trait (1 << 12), explicitly excluding NotEnabled (1 << 8).
    const traits=Number(v.accessibilityTraits());
    if (!v.isAccessibilityElement() || !(traits&4096) || (traits&256) ||
        !v.respondsToSelector_('accessibilityIncrement') || !v.respondsToSelector_('accessibilityDecrement')) return null;
    const value=progress(v.accessibilityValue());
    return value===null?null:{v,kind:'step',value};
  }
  function identify() {
    const found=[];
    for (const kind of ['UISlider','UIControl']) {
      const items=views(kind)||[];
      for (let i=0;i<Math.min(items.length,80);i++) {
        const v=items[i];
        if (kind==='UIControl' && (v.isKindOfClass_(slider) || v.isKindOfClass_(cls('UIButton')))) continue;
        const item=position(v);
        if (item && !found.some(o=>same(o.v,v))) found.push(item);
      }
    }
    // VoiceOver-adjustable tracks can be plain UIViews. Check only visible
    // bottom tracks near the center line, never unrelated labels or fields.
    const [, ,w,h]=win.bounds();
    const seen=[];
    for (const fraction of [0.83,0.87,0.90,0.93,0.96]) {
      let v=win.hitTest_withEvent_([w/2,h*fraction],null);
      for (let i=0;v && i<4 && !same(v,win);i++,v=v.superview()) {
        if (same(v,root) || seen.some(old=>same(old,v))) break;
        seen.push(v);
        if (v.isKindOfClass_(control) || !v.isAccessibilityElement() || !(Number(v.accessibilityTraits())&4096)) continue;
        const item=position(v);
        if (item && !found.some(o=>same(o.v,v))) found.push(item);
      }
    }
    if (found.length!==1) return {reason:found.length?'Mehrere Videoregler sichtbar':'Kein bedienbarer Videoregler'};
    return found[0];
  }
  function label(parent,frame,size) {
    const v=view(parent,'UILabel',frame);
    v.setFont_(font.systemFontOfSize_weight_(size,0.26));
    v.setTextColor_(white);v.setTextAlignment_(1);
    v.setAdjustsFontSizeToFitWidth_(true);v.setMinimumScaleFactor_(0.68);
    return v;
  }
  function view(parent,type,rect) {
    const v=cls(type).alloc().initWithFrame_(rect);
    if (parent) parent.addSubview_(v);
    return v;
  }
  function rounded(v,r,tint) {
    v.setBackgroundColor_(tint);
    v.layer().setCornerRadius_(r);
    v.setClipsToBounds_(true);
  }
  function target(fn) {
    const obj=view(null,'UIPageControl',[0,0,0,0]);
    obj.setTag_(++serial);
    bindings.set(serial,{obj,fn});
    return obj;
  }
  function button(rect,name,title,fn) {
    const b=view(root,'UIButton',rect);
    b.setAccessibilityLabel_(name);
    b.addTarget_action_forControlEvents_(target(fn),action,64);
    label(b,[0,0,rect[2],rect[3]],17).setText_(title);
  }
  function clear() {
    current=previous=drag=rail=hint=header=fill=null;
    bindings.clear();
    if (root) for (const child of root.subviews()||[]) child.removeFromSuperview();
  }
  function hide() {
    clear();
    expanded=false;geometry='';win=null;
    if (root) root.removeFromSuperview();
  }
  function status(main,sub,value) {
    header.setText_(main);hint.setText_(sub);
    rail.setUserInteractionEnabled_(value!=null);
    fill.setFrame_([0,0,value==null?0:Math.max(3,(width-24)*value),5]);
  }
  const percent=n=>(100*n).toFixed(1).replace('.',',')+' %';
  const sameControl=(a,b)=>a && b && same(a.v,b.v) && a.kind===b.kind && a.lo===b.lo && a.hi===b.hi;
  const steady=(a,b)=>sameControl(a,b) && Math.abs(a.value-b.value)<0.000001;
  function inspect() {
    if (!expanded || drag) return;
    let item;
    try {item=identify();} catch (_) {item={reason:'Videoregler nicht verfügbar'};}
    current=null;
    if (!item.v) {
      previous=null;stable=0;
      status(item.reason,'Pausieren und TikToks Zeitleiste zeigen',null);
    } else {
      // Two successive unchanged samples span a full polling period even
      // when the user opens the panel immediately before a timer callback.
      stable=steady(previous,item)?stable+1:0;
      if (stable>=2) {
        current=item;
        status('Detail · '+percent(item.value),item.kind==='step'?'Schrittweise · zum Verfeinern hochziehen':'Seitlich ziehen · weiter oben feiner',item.value);
      } else {
        status(previous && !stable?'Bitte Clip pausieren':'Position wird geprüft','Nur bei stillstehender Zeitleiste',null);
      }
      previous=item;
    }
  }
  function cancel() {
    drag=current=previous=null;
    status('Position wird geprüft','Clip pausieren und erneut ziehen',null);
  }
  function pan(g) {
    const state=g.state();
    if (!expanded || !current || !same(host(),win)) return;
    if (state===4 || state===5) return cancel();
    const [dx,dy]=g.translationInView_(rail);
    if (!Number.isFinite(dx+dy)) return cancel();
    if (state===1) {
      if (!steady(current,identify())) return cancel();
      drag={x:0,carry:0,value:current.value};
    }
    if (!drag || state<1 || state>3) return;
    const divisor=dy< -166?64:dy< -106?16:dy< -50?4:1;
    const movement=(dx-drag.x)/divisor;
    drag.x=dx;
    if (current.kind==='slider') {
      // Preview locally. Apply a single valueChanged only on a completed drag.
      drag.value=clamp(drag.value+movement/(width-24),0,1);
      if (state===3) {
        if (!steady(current,identify())) return cancel();
        if (Math.abs(drag.value-current.value)>0.000001) {
          const s=current;
          s.v.setValue_animated_(s.lo+drag.value*(s.hi-s.lo),false);
          s.v.sendActionsForControlEvents_(event);
        }
      }
    } else {
      drag.carry+=movement;
      if (Math.abs(drag.carry)>=25) {
        const item=identify();
        if (!sameControl(current,item) || Math.abs(drag.value-item.value)>0.000001) return cancel();
        // One standard accessibility step at most per movement, never replay a
        // backlog after touch-up or manufacture finer steps than the app offers.
        if (drag.carry>0 && item.value<1) item.v.accessibilityIncrement();
        if (drag.carry<0 && item.value>0) item.v.accessibilityDecrement();
        drag.carry=0;
        const next=position(item.v);
        if (!sameControl(item,next)) return cancel();
        drag.value=next.value;
      }
    }
    status(percent(drag.value)+' · 1/'+divisor,current.kind==='step'?'TikTok-Schritte':'Loslassen zum Übernehmen',drag.value);
    if (state===3) {drag=current=previous=null;inspect();}
  }
  function layout() {
    clear();
    const [, ,w,h]=win.bounds();
    const [top,left,bottom,right]=win.safeAreaInsets();
    width=Math.min(440,w-left-right-24);
    const maxY=h-bottom-76;
    if (!expanded) {
      root.setFrame_([left+12,maxY-58,86,44]);
      button([0,0,86,44],'Detailstopp öffnen','Detail',()=>{expanded=true;layout();});
      return;
    }
    root.setFrame_([left+(w-left-right-width)/2,Math.max(top+4,maxY-112),width,108]);
    button([width-48,3,44,44],'Detailstopp schließen','×',()=>{expanded=false;layout();});
    header=label(root,[15,6,width-64,27],16);
    hint=label(root,[15,33,width-64,22],13);
    rail=view(root,'UIView',[12,57,width-24,44]);
    rail.setAccessibilityLabel_('Videoposition');
    const track=view(rail,'UIView',[0,20,width-24,5]);
    rounded(track,2.5,white.colorWithAlphaComponent_(0.32));
    fill=view(track,'UIView',[0,0,0,5]);
    rounded(fill,2.5,mint);
    const t=target(()=>pan(g));
    const g=cls('UIPanGestureRecognizer').alloc().initWithTarget_action_(t,action);
    g.setMaximumNumberOfTouches_(1);
    rail.addGestureRecognizer_(g);
    inspect();
  }
  function tick() {
    try {
      const currentHost=host();
      if (!currentHost) {if (win) hide();return;}
      if (win && !same(win,currentHost)) hide();
      win=currentHost;
      const [, ,w,h]=win.bounds(), safe=win.safeAreaInsets();
      if (w-safe[1]-safe[3]<260 || h-safe[0]-safe[2]<205) return hide();
      if (!root) {
        root=view(null,'UIView',[0,0,0,0]);
        rounded(root,22,black.colorWithAlphaComponent_(0.86));
        whenGone(root,'setHidden:',1);whenGone(root,'removeFromSuperview',0);
      }
      const next=[w,h,...safe].join(',');
      if (next!==geometry) {geometry=next;layout();}
      else if (expanded) inspect();
      if (!same(root.superview(),win)) win.addSubview_(root);
    } catch (_) {hide();}
  }
  if (!hook('UIPageControl',action,(target,original)=>{
    const binding=bindings.get(target.tag());
    if (!active || !binding || !same(binding.obj,target)) return original();
    try {binding.fn();} catch (_) {if (expanded && hint) cancel();else hide();}
  })) return;
  onSwitch(on=>{active=!!on;if(active) tick();else hide();});
  every(0.8,tick);
  tick();
})();
