// Sekundentipp · SpringBoard only. Use the existing clock's text and geometry,
// never set the system time, time format or status bar layout constraints.
(() => {
  'use strict';
  const clockTypes=['STUIStatusBarStringView','_UIStatusBarStringView'].filter(k=>!!cls(k));
  if (!clockTypes.length) return;
  const action='stopAnimating', tag=17388041;
  const same=(a,b)=>!!a && !!b && (a===b || a.isEqual_(b));
  const clamp=(n,lo,hi)=>Math.max(lo,Math.min(hi,n));
  const font=cls('UIFont'), label=cls('UILabel');
  let active=true, seconds=false, expires=0, cancel=null, serial=0;
  let attached=null, hiddenClock=null, hiddenBell=null, signature='', lastText='';
  let receiver,button,display,date;
  const restored=new WeakSet();

  function get(o,key,...args) {
    try {return o && o.respondsToSelector_(key)?o.call(key,...args):null;}
    catch (_) {return null;}
  }
  function isLocked() {
    // Read only. If the lock state is unavailable, do not install a target.
    const mgr=get(cls('SBLockScreenManager'),'sharedInstance');
    const locked=get(mgr,'isUILocked') ?? get(mgr,'isLocked');
    return locked!==0 && locked!==false;
  }
  function nameOf(v) {
    const k=get(v,'classForCoder');
    return get(k,'description')||'';
  }
  function number(s) {
    return s.replace(/[٠-٩۰-۹０-９]/g,c=>String(c.charCodeAt(0)&15));
  }
  function parse(s) {
    if (typeof s!=='string' || s.length>94) return null;
    const lines=s.replace(/[\u200e\u200f\u2066-\u2069]/g,'').trim().split('\n');
    if (lines.length>2 || lines[0].length>21) return null;
    const first=lines[0].trim();
    // Status clocks can use a dot and a localized day-period prefix/suffix.
    // Reject rates, network names, elapsed timers, and already ticking clocks.
    const m=/^((?:(?:am|pm|vorm\.|nachm\.|午前|午後|上午|下午|ص|م)\s*)?)(\d{1,2})([:.：])([0-5]\d)((?:\s*(?:[ap]\.?\s?m\.?|vorm\.|nachm\.|午前|午後|上午|下午|ص|م))?)$/i.exec(number(first));
    if (!m || +m[2]>23 || (m[1] && m[5]) || ((m[1]||m[5]) && (+m[2]>12 || !+m[2]))) return null;
    const base=first.match(/[٠-٩۰-۹０-９]/);
    return {start:first.slice(0,first.length-m[5].length),suffix:m[5],sep:m[3],hh:m[2],mm:m[4],
      zero:base?base[0].charCodeAt(0)&~15:48,extra:lines[1]||''};
  }
  function formatted(c,now) {
    const d=new Date(now), two=n=>String(n).padStart(2,'0');
    let start=c.start;
    // At a minute boundary the native string can trail the wall clock by one
    // layout pass. Correct only that specific case, retaining local punctuation.
    if (d.getSeconds()<3 && (+c.mm+1)%60===d.getMinutes()) {
      const previous=new Date(now-60000).getHours(), h=d.getHours();
      const short=c.suffix || c.start.length>c.hh.length+3 || (+c.hh!==previous && +c.hh===(previous%12||12));
      if (+c.hh===(short?(previous%12||12):previous) && !(short && previous!==h && h%12===0)) {
        const hour=short?(h%12||12):h;
        start=start.slice(0,start.length-c.hh.length-3)+(c.hh.length===2?two(hour):String(hour))+c.sep+two(d.getMinutes());
      }
    }
    return (start+c.sep+two(d.getSeconds())).replace(/\d/g,n=>String.fromCharCode(c.zero+Number(n)))+c.suffix;
  }
  function usable(v) {
    const parsed=parse(v.text());
    if (!parsed) return null;
    const win=v.window(), parent=v.superview();
    if (!win || !parent) return null;
    const [, ,W,H]=win.bounds(), rect=v.convertRect_toView_(v.bounds(),win);
    if (!Array.isArray(rect) || !rect.every(Number.isFinite)) return null;
    const [x,y,w,h]=rect;
    // The left clock, never a centered lock-screen clock, timer or a right
    // carrier/indicator. The limits are relative to the live window bounds.
    if (!(W>=260 && x>=0 && x+w/2<W*0.34 && y>=-1 && y+h<=Math.min(H+1,95) &&
          w>=22 && w<=W*0.31 && h>=10 && h<=50)) return null;
    let host=null;
    for (let p=v,n=0;p && n<28;p=p.superview(),n++) {
      if ((p.isHidden() && !same(p,hiddenClock)) || p.alpha()<0.45) return null;
      if (/CoverSheet|LockScreen|DashBoard|ControlCenter|NotificationCenter|AlwaysOn|Passcode/i.test(nameOf(p))) return null;
      if (p!==v) {
        if (!p.isUserInteractionEnabled()) host=null;
        else if (!host) host=p;
      }
      if (same(p,win)) {
        if (!host) return null;
        return {v,win,host,parent,rect,W,H,parsed};
      }
    }
    return null;
  }
  function find() {
    // Prefer the attached clock while its whole ancestor chain is visible.
    // A replacement may be in the app-switcher window instead of the home one.
    if (attached) {
      const current=usable(attached.v);
      if (current) return current;
    }
    for (const kind of clockTypes) {
      for (const v of views(kind)||[]) {
        const candidate=usable(v);
        if (candidate) return candidate;
      }
    }
    return null;
  }
  function isBell(v) {
    if (!/StatusBar.*ImageView|UIImageView/.test(nameOf(v))) return false;
    const image=get(v,'image');
    const keys=[get(v,'accessibilityIdentifier'),get(v,'accessibilityLabel'),
      get(image,'accessibilityIdentifier'),get(image,'accessibilityLabel')];
    return keys.some(k=>typeof k==='string' && /^(?:statusbar)?(?:silenc(?:e|ed)|silent(?:mode)?(?:on)?|muted?|ringer(?:off|muted)|bellslash(?:fill)?|stumm(?:geschaltet|modus)?|lautlos(?:modus)?)(?:indicator|icon|item|ein|aktiviert)?$/.test(k.toLowerCase().replace(/[^a-zäöü]/g,'')));
  }
  function conceal(v) {
    if (v.isHidden()) return;
    if (!restored.has(v)) {whenGone(v,'setHidden:',0);restored.add(v);}
    v.setHidden_(true);
  }
  function restore() {
    if (hiddenClock) get(hiddenClock,'setHidden:',false);
    if (hiddenBell) get(hiddenBell,'setHidden:',false);
    hiddenClock=hiddenBell=null;
  }
  function unmount() {
    if (button && button.superview()) {
      button.removeFromSuperview();
      button.setAccessibilityValue_(null);
      display.setText_('');date.setText_('');
    }
    restore();
    attached=null;signature=lastText='';
  }
  function off() {
    seconds=false;expires=0;
    unmount();
  }
  function measure(c) {
    const [x,y,w,h]=c.rect;
    let left=x, right=x+w, bell=null;
    if (seconds) {
      // Borrow a little space from the left margin, not from the island.
      left=Math.min(x,Math.max(9,x-18));
      right=Math.max(x+w,Math.min(c.W*0.315,x+w+14));
    }
    const hide=seconds && !!pref('hideSilent');
    for (const sibling of c.parent.subviews()||[]) {
      if (same(sibling,c.v) || same(sibling,button) || sibling.alpha()<0.12 ||
          (sibling.isHidden() && !same(sibling,hiddenBell))) continue;
      const [l,t,a,b]=sibling.convertRect_toView_(sibling.bounds(),c.win);
      if (a<1 || b<1 || t>=y+h+1 || t+b<=y-1) continue;
      if (hide && !bell && a<32 && b<32 && l>=x+w-2 && l<x+w+18 && isBell(sibling)) {
        bell=sibling; continue;
      }
      if (l>=x+w-2) right=Math.min(right,l-2);
      else if (l+a<=x+2) left=Math.max(left,l+a+2);
    }
    if (hiddenBell && !same(hiddenBell,bell)) {get(hiddenBell,'setHidden:',false);hiddenBell=null;}
    if (bell) {conceal(bell);hiddenBell=bell;}
    const tapH=Math.min(44,c.H);
    const tapY=clamp(y+(h-tapH)/2,0,c.H-tapH);
    const bounds=c.win.convertRect_toView_([left,tapY,right-left,tapH],c.host);
    return {bounds,h,center:y+h/2-tapY,width:right-left};
  }
  function makeControls() {
    receiver=cls('UIActivityIndicatorView').alloc().initWithActivityIndicatorStyle_(100);
    receiver.setTag_(tag);
    button=cls('UIButton').alloc().initWithFrame_([0,0,1,1]);
    button.setTag_(tag);
    button.addTarget_action_forControlEvents_(receiver,action,64);
    button.setIsAccessibilityElement_(true);
    button.setAccessibilityHint_('Doppeltippen wechselt die Uhrzeitanzeige.');
    whenGone(button,'setHidden:',1);whenGone(button,'removeFromSuperview',0);
    function field() {
      const l=label.alloc().initWithFrame_([0,0,1,1]);
      l.setTextAlignment_(1);l.setAdjustsFontSizeToFitWidth_(true);
      l.setMinimumScaleFactor_(0.56);
      l.setUserInteractionEnabled_(false);l.setIsAccessibilityElement_(false);
      l.setHidden_(true);
      button.addSubview_(l);
      return l;
    }
    display=field();date=field();
  }
  function draw(c,now) {
    if (attached && (!same(c.v,attached.v) || !same(c.host,attached.host))) unmount();
    attached=c;
    const {bounds,h,center,width}=measure(c);
    if (width<22 || !bounds || !bounds.every(Number.isFinite)) {off();return;}
    const extra=c.parsed.extra;
    // Very narrow clusters can keep the native time and a separate, smaller
    // seconds line. Don't borrow that line if 2nd already uses it for a date.
    const compact=seconds && !extra && bounds[3]>=30 &&
      width<(c.parsed.start.length+c.parsed.suffix.length+3)*5.8;
    const split=!!extra || compact;
    const pt=clamp(Number(get(get(c.v,'font'),'pointSize'))||16,13,19);
    const fingerprint=[...bounds,center,pt,extra,seconds,compact].join('|');
    if (fingerprint!==signature) {
      button.setFrame_(bounds);
      button.setAccessibilityLabel_(seconds?'Sekunden ausblenden':'Sekunden anzeigen');
      const lineH=split?19:Math.max(h,24);
      const top=clamp(center-(lineH+(split?11:0))/2,0,Math.max(0,bounds[3]-lineH-(split?11:0)));
      display.setFont_(font.monospacedDigitSystemFontOfSize_weight_(split?14:pt,0.3));
      display.setFrame_([0,top,width,lineH]);
      if (split) {
        date.setFrame_([0,top+lineH-1,width,11]);
        date.setFont_(font.monospacedDigitSystemFontOfSize_weight_(compact?11:9,0.16));
        date.setText_(extra);
      }
      date.setHidden_(!seconds || !split);
      display.setHidden_(!seconds);
      if (!seconds) button.setAccessibilityValue_(null);
      lastText='';
      signature=fingerprint;
    }
    if (!same(button.superview(),c.host)) c.host.addSubview_(button);
    if (seconds) {
      const ink=c.v.textColor() || c.v.tintColor();
      if (ink) {display.setTextColor_(ink);if (split) date.setTextColor_(ink);}
      const value=formatted(c.parsed,now);
      const speech=value+(extra?', '+extra:'');
      if (speech!==lastText) {
        if (compact) {
          const end=value.length-c.parsed.suffix.length;
          display.setText_(value.slice(0,end-3)+c.parsed.suffix);
          date.setText_(value.slice(end-2,end)+' s');
        } else display.setText_(value);
        button.setAccessibilityValue_(speech);
        lastText=speech;
      }
      conceal(c.v);hiddenClock=c.v;
    } else {
      restore();
      if (lastText) button.setAccessibilityValue_(null);
      lastText='';
    }
  }
  function update() {
    if (!active) return;
    try {
      if (isLocked()) return off();
      const now=Date.now();
      if (seconds && expires && now>=expires) {seconds=false;expires=0;}
      const c=find();
      if (!c) {unmount();return;}
      draw(c,now);
    } catch (_) {off();}
  }
  function schedule() {
    const id=++serial;
    if (cancel) cancel();
    cancel=null;
    if (!active) return;
    if (seconds) {
      // Re-align at each second boundary. A delayed callback never increments
      // a counter or drifts across app transitions.
      const now=Date.now();
      const wait=Math.min(1010-now%1000,expires?expires-now:Infinity);
      after(Math.max(0.06,wait/1000),()=>{
        if (serial!==id || !active) return;
        update();schedule();
      });
    } else {
      cancel=every(1.25,()=>{if (serial===id) update();});
    }
  }
  function deadline() {
    const duration=clamp(Number(pref('duration'))||15,5,120);
    expires=seconds && pref('timeout')?Date.now()+duration*1000:0;
  }
  function tap() {
    if (!attached || isLocked() || !usable(attached.v)) {off();schedule();return;}
    seconds=!seconds;
    deadline();update();schedule();
  }
  makeControls();
  if (!hook('UIActivityIndicatorView',action,(obj,original)=>{
    if (!active || obj.tag()!==tag || !same(obj,receiver)) return original();
    try {tap();} catch (_) {off();schedule();}
  })) return;
  onSwitch(on=>{
    active=!!on;if (!active) off();else update();
    schedule();
  });
  onPrefs(()=>{signature='';deadline();update();schedule();});
  update();schedule();
})();
