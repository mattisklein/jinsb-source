// Seconds 0.4.0 · status bar and prominent lock screen clocks.
// Never rewrite, hide or scale the original time. No frame or constraint edits
// to either native view. Temporary visual offsets expire on their own.
(() => {
  'use strict';
  const clockTypes=['STUIStatusBarStringView','_UIStatusBarStringView'].filter(k=>!!cls(k));
  const displays=['CSProminentDisplayView','SBFLockScreenDateView'].filter(k=>!!cls(k));
  const action='endRefreshing', tag=17388043;
  const same=(a,b)=>!!a && !!b && (a===b || a.isEqual_(b));
  const clamp=(n,lo,hi)=>Math.max(lo,Math.min(hi,n));
  const label=cls('UILabel'), animation=cls('CABasicAnimation');
  const moveKey='io.github.mattisklein.seconds.offset', glideKey=moveKey+'.glide';
  const duration=0.25, scale=Math.max(1,Number(typeof device==='object' && device.scale)||2);
  const ceil=n=>Math.ceil(n*scale-1e-7)/scale;
  const valid=r=>Array.isArray(r) && r.length===4 && r.every(Number.isFinite) && r[2]>0 && r[3]>0;
  // User choice is independent of whether the current host can draw it.
  let active=true, seconds=true, serial=0;
  let pending=false, layoutSerial=0, refreshing=false, lastTap=-Infinity;
  const slots=[];
  let lastIssue='';
  function note(issue) {
    if (lastIssue!==issue && typeof log==='function') log('Seconds: '+issue);
    lastIssue=issue;
  }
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
  function digits(c,n) {
    return String(n).padStart(2,'0').replace(/\d/g,d=>String.fromCharCode(c.zero+Number(d)));
  }
  // UIKit may swap its minute slightly before or after a wall-clock tick.
  // Couple the two readings at this edge without ever writing into iOS's label.
  // Read wall time afresh after suspension, never advance an internal counter.
  let probe=0, probing=false;
  function syncFields(now) {
    for (const slot of slots) {
      try { slot.sync(now); } catch (_) {}
    }
    syncLock(now);
  }
  function retryEdge(ms) {
    if (probing || !active) return;
    const id=++probe;
    probing=true;
    after(ms<180?0.035:0.105,()=>{
      if (id!==probe || !active) return;
      probing=false;
      syncFields(Date.now());
    });
  }
  function readSecond(p,now) {
    const date=new Date(now), second=date.getSeconds();
    if (!p || +p.mm===date.getMinutes()) return second;
    function matches(d) {
      const h=d.getHours();
      return +p.mm===d.getMinutes() && (+p.hh===h || +p.hh===(h%12||12));
    }
    if (second===59 && matches(new Date(now+1000))) return 0;
    // A busy system can leave the old minute drawn for longer than a
    // second. Keep :59 there, but bound the fast probes to the first second.
    if (matches(new Date(now-60000))) {
      if (second===0) retryEdge(date.getMilliseconds());
      return 59;
    }
    return second;
  }
  function reading(p,now) {
    const sec=digits(p,readSecond(p,now));
    return {extra:p.suffix?' '+sec+' s':p.sep+sec,
      spoken:p.start+p.sep+sec+p.suffix+(p.extra?', '+p.extra:'')};
  }
  function usable(v) {
    const parsed=parse(v.text());
    if (!parsed) return null;
    const win=v.window(), parent=v.superview();
    if (!win || !parent) return null;
    const [, ,W,H]=win.bounds(), rect=v.convertRect_toView_(v.bounds(),win);
    if (!Array.isArray(rect) || !rect.every(Number.isFinite)) return null;
    const [x,y,w,h]=rect;
    // A small left status clock can also be present above Notification Center.
    // The two allowed status string classes and these narrow bounds exclude
    // the prominent lock-screen date and time, timers and right indicators.
    if (!(W>=260 && x>=0 && x+w/2<W*0.34 && y>=-1 && y+h<=Math.min(H+1,95) &&
          w>=22 && w<=W*0.31 && h>=10 && h<=50)) return null;
    let host=null, occluded=false;
    for (let p=v,n=0;p && n<28;p=p.superview(),n++) {
      if (same(v,p) && (p.isHidden() || p.alpha()<0.01)) return null;
      // A host fading between the launcher and an app carries its own clock
      // and the appended digits together. Prepare the incoming host even
      // before its parent window fades in. Never escape a hidden ancestor.
      if (/ProminentTime|LockScreenDate|ControlCenter|AlwaysOn|Passcode/i.test(nameOf(p))) return null;
      if (!same(p,v)) {
        if (!p.isUserInteractionEnabled()) host=null;
        else if (!host && !occluded) host=p;
        if (p.isHidden() || p.alpha()<0.01) occluded=true;
      }
      if (same(p,win)) {
        // Noninteractive bars can still draw the current setting. Mount
        // inside their native container instead of creating a new window.
        return {v,win,host:host||parent,interactive:!!host,parent,rect,W,H,parsed};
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
  function canAnimate() {
    if (pref('animate')===false || pref('animate')===0) return false;
    const ax=get(cls('AXSettings'),'sharedInstance');
    const reduced=get(ax,'reduceMotionEnabled') ?? get(ax,'isReduceMotionEnabled') ??
      get(cls('UIAccessibility'),'isReduceMotionEnabled');
    return !reduced && get(cls('UIView'),'areAnimationsEnabled')!==false;
  }
  function geometry(v,win) {
    const r=v.convertRect_toView_(v.bounds(),win);
    return valid(r)?r:null;
  }
  function activeIcon(v) {
    const name=nameOf(v);
    if (!/^(?:STUI|_?UI)StatusBar.*ImageView$|^UIImageView$/.test(name)) return false;
    const id=[name,get(v,'accessibilityIdentifier'),get(v,'accessibilityLabel'),
      get(get(v,'image'),'accessibilityIdentifier')].join(' ');
    // Treat privacy and activity indicators as immovable boundaries.
    if (/privacy|camera|microphone|record|location|navigation|capture|call|tracking|kamera|mikrofon|standort|aufnahme|anruf|gps|airplay|hotspot/i.test(id)) return false;
    return /StatusBar/.test(name) || /focus|fokus|moon|bed|bell|silent|stumm/i.test(id);
  }
  // One overlay per live clock. SpringBoard frequently cross-fades two
  // separate bars. Reparenting a single label makes the incoming one blink.
  // Keep the pool bounded, including its whenGone registrations.
  function createSlot(index) {
    let attached=null, hiddenBell=null, run=null, effect=0;
    let receiver,button,display,clip,measure,gesture,grace=false;
    function room(c) {
      const [x,y,w,h]=c.rect;
      const area=get(c.win,'safeAreaInsets')||[0,0,0,0];
      let left=Math.max(9,area[1]||0), right=c.W/2-3, cutout=false;
      const list=[];
      function limit(edge) {
        if (edge>0 && edge<=c.W/2) {right=Math.min(right,edge);cutout=true;}
      }
      // Read the current leading region, center exclusion and actual neighbors.
      // These can change with Live Activities, display zoom or rotation.
      let branch=c.v;
      for (let p=c.parent,i=0;p && i<7;p=p.superview(),i++) {
        if (get(p,'clipsToBounds')) {
          const r=geometry(p,c.win);
          if (r) {left=Math.max(left,r[0]);right=Math.min(right,r[0]+r[2]);}
        }
        for (const guide of get(p,'layoutGuides')||[]) {
          const key=String(get(guide,'identifier')||'');
          const rect=get(guide,'layoutFrame');
          if (!valid(rect)) continue;
          const r=p.convertRect_toView_(rect,c.win);
          if (!valid(r) || r[1]>=y+h || r[1]+r[3]<=y) continue;
          if (/island|cutout|sensor|pill|notch|aperture|centerregion/i.test(key) && r[0]>=x+w) limit(r[0]-5);
          if (/leadingregion|leftregion|leadingcontent|leftcontent/i.test(key) && r[0]<=x+1 && r[0]+r[2]>=x+w-1) {
            left=Math.max(left,r[0]);limit(r[0]+r[2]);
          }
        }
        for (const v of p.subviews()||[]) {
          if (same(v,button) || slots.some(s=>same(s.button,v)) || same(v,branch) || v.alpha()<0.1 || (v.isHidden() && !same(v,hiddenBell))) continue;
          const r=geometry(v,c.win);
          if (!r) continue;
          const [l,t,a,b]=r;
          if (t>=y+h+1 || t+b<=y-1 || l>c.W/2) continue;
          if (l+a<=x+1) {left=Math.max(left,l+a+2);continue;}
          if (/Island|Pill|Cutout|Sensor|Aperture|Notch/i.test(nameOf(v))) {limit(l-5);continue;}
          if (l>=x+w-2 && a>1 && b>1) list.push({v,l,w:a,h:b});
        }
        branch=p;
        if (same(p,c.win) || !/StatusBar/.test(nameOf(p))) break;
      }
      list.sort((a,b)=>a.l-b.l);
      const first=list[0];
      const icon=first && first.l-x-w<=18 && first.w>=9 && first.w<=32 &&
        first.h>=9 && first.h<=32 && activeIcon(first.v)?first:null;
      const hide=icon && !!pref('hideSilent') && isBell(icon.v);
      const end=icon?icon.l+icon.w:x+w;
      // On a 402 pt iPhone 18 Pro the leading group moves from 49…114 to
      // 33…98 when the island expands. Use the actual leading margin, retaining
      // 18 pt of unclaimed space and limiting the extension to the group size.
      // That permits a trailing edge of 142 pt normally, 113 pt when expanded.
      if (!cutout) right=Math.min(right,Math.max(end,Math.min(end+x-18,end+0.44*(end-x),c.W/2-57)));
      const block=list[icon?1:0];
      if (block) right=Math.min(right,block.l-3);
      return {left:Math.min(x,left),right,icon:hide?null:icon,hide:hide?icon.v:null};
    }
    function writeText(target,s,attrs) {
      const str=attrs && get(cls('NSAttributedString').alloc(),'initWithString:attributes:',s,attrs);
      if (str) target.setAttributedText_(str);else target.setText_(s);
    }
    function metrics(c,stamp) {
      const p=c.parsed, v=c.v;
      const source=get(v,'attributedText');
      const attrs=source && get(source,'attributesAtIndex:effectiveRange:',Math.max(0,p.start.length-1),0);
      const face=get(source,'attribute:atIndex:effectiveRange:','NSFont',Math.max(0,p.start.length-1),0) || v.font();
      if (!face) return null;
      const line=Number(get(face,'lineHeight')) || c.rect[3];
      const tint=v.textColor() || v.tintColor();
      function typeset(target,s) {
        target.setFont_(face);
        writeText(target,s,attrs);
        if (tint) target.setTextColor_(tint);
        const measured=target.intrinsicContentSize();
        return measured && Number.isFinite(measured[0]) && measured[0]>0?ceil(measured[0]):0;
      }
      // Keep an existing AM/PM suffix intact. The small unit makes a trailing
      // seconds field unambiguous without editing the original attributed text.
      const actual=typeset(display,stamp.extra);
      const sample=typeset(measure,p.suffix?' '+digits(p,58)+' s':p.sep+digits(p,58));
      const native=get(v,'intrinsicContentSize');
      const base=(!p.extra && native && native[0]>0)?native[0]:typeset(measure,p.start+p.suffix);
      if (!base || !actual || !sample || line<7 || line>40) return null;
      return {line,base:Math.min(c.rect[2],base),width:ceil(Math.max(actual,sample)+1/scale),
        spoken:stamp.spoken};
    }
    function plan(c,now) {
      const stamp=reading(c.parsed,now);
      const m=metrics(c,stamp);
      if (!m) {
        // UIKit can report zero intrinsic size while exchanging attributed
        // strings. Reuse measured geometry for one sample, never past a move.
        if (run && !grace && run.geometry===c.rect.join(',')) {
          grace=true;
          const held=run.measurement;
          display.setText_(stamp.extra);
          return layout(c,{...held,spoken:stamp.spoken});
        }
        note('Schrift nicht messbar.');return null;
      }
      grace=false;
      return layout(c,m);
    }
    function layout(c,m) {
      const [x,y,w,h]=c.rect, {left,right,icon,hide}=room(c);
      const align=get(c.v,'textAlignment');
      const extra=w-m.base;
      const start=x+(align===1?extra/2:align===2?extra:0);
      const join=start+m.base;
      const gap=icon?clamp(icon.l-join,2,5):0;
      const needed=join+m.width+gap+(icon?icon.w:0);
      // Round the available icon travel down FIRST. Independent upwards
      // rounding of the two translations used to reject otherwise valid
      // layouts by one physical pixel at certain minute boundaries.
      const maxMove=icon ? Math.floor((right-icon.l-icon.w)*scale+1e-7)/scale : 0;
      if (maxMove<0) return null;
      const edge=icon ? icon.l+icon.w+maxMove : right;
      const clockX=-ceil(Math.max(0,needed-edge));
      if (start+clockX<left-0.01) {
        note('Zu wenig Platz für Sekunden ('+[left,right,start,needed,m.width].map(Math.round).join('/')+').');
        return null;
      }
      const iconX=icon?Math.min(maxMove,ceil(Math.max(0,join+clockX+m.width+gap-icon.l))):0;
      if (icon && icon.l+icon.w+iconX>right+0.01) return null;
      const cy=paddedCenter(y,h,m.line,c.parsed.extra);
      const tapH=Math.min(44,c.H);
      const touch=[start+clockX,clamp(y+(h-tapH)/2,0,c.H-tapH),m.base+m.width,tapH];
      const frame=c.win.convertRect_toView_(touch,c.host);
      if (!valid(frame) || Math.abs(frame[2]-touch[2])>1) return null;
      return {clock:c.v,clockX,icon:icon?icon.v:null,iconX,hide,frame,measurement:m,geometry:c.rect.join(','),
        local:[m.base,cy-touch[1]-m.line/2,m.width,m.line],spoken:m.spoken};
    }
    function paddedCenter(y,h,line,extra) {
      return extra?y+line/2:y+h/2;
    }
    function remove(v,key) {if (v) get(v.layer(),'removeAnimationForKey:',key);}
    function animate(v,key,property,from,to,time,relative) {
      const a=animation.animationWithKeyPath_(property);
      a.setFromValue_(from);a.setToValue_(to);
      a.setDuration_(time);a.setAdditive_(!!relative);
      const curve=get(cls('CAMediaTimingFunction'),'functionWithName:','easeInEaseOut');
      if (curve) a.setTimingFunction_(curve);
      v.layer().addAnimation_forKey_(a,key);
    }
    // An additive presentation offset leaves iOS's model frame, Auto Layout and
    // transforms untouched. Renew while showing seconds; a disconnected host
    // cannot leave an offset permanently installed.
    function shift(v,dx,last,smooth) {
      if (!v) return;
      if (dx) animate(v,moveKey,'position.x',dx,dx,1.8,true);
      else remove(v,moveKey);
      if (smooth && dx!==last) animate(v,glideKey,'position.x',last-dx,0,duration,true);
      else if (!smooth && dx!==last) remove(v,glideKey);
    }
    function reveal(open,r) {
      const width=r.local[2], delta=width+r.clockX;
      // The clipping edge advances with the neighbor. The seconds glide into
      // that space rather than drawing over the hours or the status symbol.
      animate(clip,glideKey,'bounds.size.width',open?0:width,open?width:0,duration,false);
      animate(clip,moveKey,'position.x',open?-delta+width/2:0,open?0:-delta+width/2,duration,true);
      animate(display,glideKey,'position.x',open?-width:0,open?0:-width,duration,true);
      if (open) animate(clip,moveKey+'.fade','opacity',0,1,duration,false);
      else {
        clip.setAlpha_(0);
        animate(clip,moveKey+'.fade','opacity',1,0,duration,false);
      }
    }
    function restore(smooth) {
      const old=run;
      run=null;
      const id=++effect;
      if (old) {
        shift(old.clock,0,old.clockX,smooth);
        shift(old.icon,0,old.iconX,smooth);
      }
      function finish() {
        if (id!==effect) return;
        clip.setHidden_(true);
        remove(clip,glideKey);remove(clip,moveKey);remove(display,glideKey);
        remove(clip,moveKey+'.fade');
        if (hiddenBell) get(hiddenBell,'setHidden:',false);
        hiddenBell=null;
      }
      if (smooth && old) {
        reveal(false,old);
        after(duration,finish);
      } else finish();
    }
    function unmount() {
      gesture.setEnabled_(false);
      attached=null;grace=false;
      restore(false);
      if (button && button.superview()) {
        button.removeFromSuperview();
        button.setAccessibilityValue_(null);
      }
    }
    function makeControls() {
      receiver=cls('UIRefreshControl').alloc().initWithFrame_([0,0,1,1]);
      receiver.setTag_(tag+index);
      button=cls('UIButton').alloc().initWithFrame_([0,0,1,1]);
      button.setTag_(tag);button.setIsAccessibilityElement_(true);
      // touchUpInside also fires at the end of a drag that stayed inside or
      // returned to the button. Only UIKit's single-finger tap recognizer may
      // toggle the shared choice. Let status bar and system swipes proceed.
      gesture=cls('UITapGestureRecognizer').alloc().initWithTarget_action_(receiver,action);
      gesture.setNumberOfTapsRequired_(1);
      gesture.setNumberOfTouchesRequired_(1);
      gesture.setCancelsTouchesInView_(false);
      gesture.setDelaysTouchesBegan_(false);
      gesture.setDelaysTouchesEnded_(false);
      button.addGestureRecognizer_(gesture);
      button.setAccessibilityHint_('Doppeltippen wechselt die Uhrzeitanzeige.');
      whenGone(button,'setHidden:',1);whenGone(button,'removeFromSuperview',0);
      clip=cls('UIView').alloc().initWithFrame_([0,0,1,1]);
      clip.setClipsToBounds_(true);clip.setUserInteractionEnabled_(false);clip.setHidden_(true);
      button.addSubview_(clip);
      function field() {
        const l=label.alloc().initWithFrame_([0,0,1,1]);
        l.setAdjustsFontSizeToFitWidth_(false);l.setTextAlignment_(0);
        l.setUserInteractionEnabled_(false);l.setIsAccessibilityElement_(false);
        return l;
      }
      display=field();measure=field();clip.addSubview_(display);
    }
    function draw(c,now,transition) {
      if (attached && (!same(c.v,attached.v) || !same(c.host,attached.host) || !same(c.win,attached.win))) unmount();
      if (!attached || attached.interactive!==c.interactive) {
        gesture.setEnabled_(c.interactive);
        button.setUserInteractionEnabled_(c.interactive);
      }
      attached=c;
      button.setAlpha_(c.v.alpha());
      const r=seconds?plan(c,now):null;
      if (!r) {
        // Insufficient space or a transient layout is not a request to turn
        // seconds off. Retry on the next sample, without replaying the entrance.
        const smooth=!!run && !seconds && transition && canAnimate();
        const [x,y,w,h]=c.rect, ht=Math.min(44,c.H);
        const normal=c.win.convertRect_toView_([x,clamp(y+(h-ht)/2,0,c.H-ht),w,ht],c.host);
        if (!valid(normal)) return unmount();
        restore(smooth);
        const id=effect;
        if (smooth) after(duration,()=>{if (effect===id) button.setFrame_(normal);});
        else button.setFrame_(normal);
        button.setAccessibilityLabel_(seconds?'Sekunden ausblenden':'Sekunden anzeigen');button.setAccessibilityValue_(null);
      } else {
        ++effect;
        const old=run;
        if (old && old.icon && !same(old.icon,r.icon)) shift(old.icon,0,old.iconX,false);
        if (hiddenBell && !same(hiddenBell,r.hide)) {get(hiddenBell,'setHidden:',false);hiddenBell=null;}
        if (r.hide && !r.hide.isHidden()) {
          if (!restored.has(r.hide)) {whenGone(r.hide,'setHidden:',0);restored.add(r.hide);}
          hiddenBell=r.hide;r.hide.setHidden_(true);
        }
        run=r;
        const smooth=transition && !old && canAnimate();
        shift(r.clock,r.clockX,old?old.clockX:0,smooth);
        shift(r.icon,r.iconX,old && same(old.icon,r.icon)?old.iconX:0,smooth);
        button.setFrame_(r.frame);
        clip.setFrame_(r.local);
        display.setFrame_([0,0,r.local[2],r.local[3]]);
        if (!old) {remove(clip,moveKey+'.fade');clip.setAlpha_(1);}
        clip.setHidden_(false);
        if (smooth) reveal(true,r);
        button.setAccessibilityLabel_('Sekunden ausblenden');
        button.setAccessibilityValue_(r.spoken);
      }
      if (!same(button.superview(),c.host)) c.host.addSubview_(button);
    }
    // Text-only fast path inside the native minute update. No view traversal
    // or layout changes while UIKit is still applying the new time.
    function sync(now) {
      if (!active || !seconds || !run || !attached) return;
      const p=parse(attached.v.text());
      if (!p) {
        button.setAccessibilityValue_(null);
        run.spoken=null;
        changed();
        return;
      }
      const stamp=reading(p,now);
      if (display.text()!==stamp.extra) {
        const attrs=get(get(display,'attributedText'),'attributesAtIndex:effectiveRange:',0,0);
        writeText(display,stamp.extra,attrs);
      }
      if (run.spoken!==stamp.spoken) button.setAccessibilityValue_(stamp.spoken);
      run.spoken=stamp.spoken;
    }
    function acceptsTap() {
      if (!attached || !attached.interactive || !gesture.isEnabled() || gesture.state()!==3 ||
          !same(gesture.view(),button) || !same(button.superview(),attached.host)) return false;
      const c=usable(attached.v);
      if (!c || !same(c.host,attached.host) || !same(c.win,attached.win)) return false;
      const [x,y]=gesture.locationInView_(button);
      const [, ,w,h]=button.bounds();
      return x>=0 && y>=0 && x<=w && y<=h;
    }
    makeControls();
    return {draw,sync,unmount,acceptsTap,receiver,button,clock:()=>attached && attached.v};
  }

  // A separate, non-interactive field in the prominent display's coordinates.
  // Leave the native time (including stretched Liquid Glass), date and widgets alone.
  const enabled=key=>{const value=pref(key);return value!==false && value!==0;};
  let badge=null, lockClock=null;
  function sheetVisible() {
    if (!enabled('lockSeconds')) return false;
    const light=get(cls('SBBacklightController'),'sharedInstance');
    const on=get(light,'screenIsOn');
    if (on===false || on===0 || get(light,'isAlwaysOn')) return false;
    const sheet=get(cls('SBCoverSheetPresentationManager'),'sharedInstance');
    const mgr=get(cls('SBLockScreenManager'),'sharedInstance');
    return !get(sheet,'isTransitioning') && !get(mgr,'isPasscodeViewVisible') &&
      !!(get(mgr,'isUILocked') || get(mgr,'isLocked') || get(sheet,'isPresented'));
  }
  function inspectTime(clock,host) {
    if (!clock || !host || same(host,clock) || get(host,'usesEditingLayout')) return null;
    const win=clock.window();
    if (!win || !same(win,host.window())) return null;
    const [,,W,H]=win.bounds();
    const r=geometry(clock,win);
    if (!r || W<280 || W>640 || H<=W || r[2]<55 || r[3]<35 || r[3]>H*0.58 ||
        r[1]<0 || r[1]>H*0.55 || r[0]+r[2]/2<0 || r[0]+r[2]/2>W) return null;
    const path=[];
    let found=false;
    for (let v=clock;v && path.length<30;v=v.superview()) {
      if (v.isHidden() || v.alpha()<0.05 || /Passcode|AlwaysOn|PosterEditor|Customize|StandBy/.test(nameOf(v))) return null;
      if (same(v,host)) found=true;
      path.push(v);
      if (same(v,win)) return found?{clock,host,win,r,W,H,path}:null;
    }
    return null;
  }
  function locateTime() {
    if (lockClock) {
      const current=inspectTime(lockClock.clock,lockClock.host);
      if (current) return current;
    }
    for (const kind of displays) {
      for (const host of views(kind)||[]) {
        for (const sel of ['timeView','timeLabel','_timeLabel']) {
          const candidate=inspectTime(get(host,sel),host);
          if (candidate) return candidate;
        }
      }
    }
    if (cls('CSProminentTimeView')) {
      for (const clock of views('CSProminentTimeView')||[]) {
        for (let host=clock.superview(),i=0;host && i<12;host=host.superview(),i++) {
          if (!displays.includes(nameOf(host).split('.').pop())) continue;
          const candidate=inspectTime(clock,host);
          if (candidate) return candidate;
          break;
        }
      }
    }
    return null;
  }
  function badgeFrame(c,w,h) {
    const {W,H,r,win,host,path}=c;
    const safe=get(win,'safeAreaInsets')||[0,0,0,0];
    const y=ceil(r[1]+r[3]+6), margin=Math.min(32,Math.round(W*0.08));
    const left=Math.max(margin,r[0]),right=Math.min(W-margin,r[0]+r[2])-w;
    const center=(left+right)/2;
    const pos=pref('lockAlign');
    const xs=pos==='Links'||pos===2?[left,center,right]:pos==='Mitte'||pos===1?[center,right,left]:[right,center,left];
    if (right<left || y+h>H-(safe[2]||0)-16) return null;
    const obstacles=[], clips=[];
    let above=false;
    for (let i=1;i<path.length;i++) {
      const parent=path[i];
      if (same(parent,host)) above=true;
      if (above && get(parent,'clipsToBounds')) {
        const clip=geometry(parent,win);
        if (!clip) return null;
        clips.push(clip);
      }
      // Only inspect geometry of nearby siblings. Never read a notification or widget.
      for (const item of parent.subviews()||[]) {
        if (same(item,path[i-1]) || (badge && same(item,badge.root)) || item.isHidden() || item.alpha()<0.05) continue;
        const box=geometry(item,win);
        if (!box || box[1]+box[3]<=y-3 || box[1]>=y+h+3 || box[3]>H*0.44) continue;
        if (!above || same(parent,host) || /Complication|Widget|Notification|ShortLook|MediaControls|Platter|LiveActivity/.test(nameOf(item))) obstacles.push(box);
      }
      if (same(parent,win)) break;
    }
    for (let x of xs) {
      x=ceil(x);
      if (clips.some(([l,t,a,b])=>x<l || y<t || x+w>l+a || y+h>t+b)) continue;
      if (obstacles.some(([l,,a])=>x+w+3>l && x<l+a+3)) continue;
      const frame=win.convertRect_toView_([x,y,w,h],host);
      if (valid(frame) && Math.abs(frame[2]-w)<1 && Math.abs(frame[3]-h)<1) return frame;
    }
    return null;
  }
  function buildBadge() {
    function make(kind) {
      const v=cls(kind).alloc().initWithFrame_([0,0,1,1]);
      v.setUserInteractionEnabled_(false);
      v.setIsAccessibilityElement_(false);
      return v;
    }
    const root=make('UIView'), text=make('UILabel'), colors=cls('UIColor');
    root.setHidden_(true);
    whenGone(root,'setHidden:',1);whenGone(root,'removeFromSuperview',0);
    const tint=colors.colorWithRed_green_blue_alpha_(0.055,0.06,0.105,0.40);
    let glass=null;
    try {
      const effect=get(cls('UIGlassEffect'),'effectWithStyle:',0);
      if (effect) {
        get(effect,'setTintColor:',tint);
        const view=make('UIVisualEffectView');
        view.setEffect_(effect);
        root.addSubview_(view);
        glass=view;
      }
    } catch (_) { /* use the translucent background on older systems */ }
    text.setTextColor_(colors.whiteColor());
    text.setTextAlignment_(1);
    text.setShadowColor_(colors.colorWithRed_green_blue_alpha_(0,0,0,0.33));
    text.setShadowOffset_([0,1/scale]);
    root.addSubview_(text);
    return {root,text,glass,tint};
  }
  function clearLock() {
    lockClock=null;
    if (badge && badge.root.superview()) {
      badge.root.setHidden_(true);
      badge.root.removeFromSuperview();
    }
  }
  function syncLock(now) {
    if (!lockClock || !badge) return;
    try {
      const {clock,host}=lockClock;
      let p=parse(get(clock,'text')) || parse(get(get(clock,'textLabel'),'text')) ||
        parse(get(clock,'accessibilityLabel'));
      if (!p) {
        const stamp=get(clock,'displayDate') || get(host,'displayDate') || get(clock,'date') || get(host,'date');
        const t=stamp instanceof Date?stamp.getTime()/1000:get(stamp,'timeIntervalSince1970');
        if (Number.isFinite(t) && Math.abs(now-t*1000)<62000) {
          const d=new Date(t*1000);
          p={hh:d.getHours(),mm:d.getMinutes(),zero:48,sep:':'};
        }
      }
      const value=(p?p.sep:':')+digits(p||{zero:48},readSecond(p,now));
      if (value!==badge.value) {badge.text.setText_(value);badge.value=value;}
    } catch (_) { clearLock(); }
  }
  function updateLock() {
    if (!sheetVisible()) return clearLock();
    const c=locateTime();
    if (!c) return clearLock();
    const size=clamp(Math.round(Number(pref('lockSize'))||26),16,34);
    const w=2*Math.ceil(1.25*size), h=2*Math.ceil(0.8*size);
    const frame=badgeFrame(c,w,h);
    if (!frame) return clearLock();
    if (!badge) badge=buildBadge();
    const {root,glass,text,tint}=badge, panel=enabled('lockGlass');
    const key=[size,panel,...frame].join(',');
    if (key!==badge.key) {
      root.setFrame_(frame);
      root.layer().setCornerRadius_(h/2);
      root.setClipsToBounds_(true);
      root.setBackgroundColor_(panel && !glass?tint:cls('UIColor').clearColor());
      if (glass) {
        glass.setFrame_([0,0,w,h]);glass.layer().setCornerRadius_(h/2);
        glass.setClipsToBounds_(true);glass.setHidden_(!panel);
      }
      text.setFrame_([0,0,w,h]);
      text.setFont_(cls('UIFont').monospacedDigitSystemFontOfSize_weight_(size,0.22));
      badge.key=key;
    }
    if (!same(root.superview(),c.host)) c.host.addSubview_(root);
    lockClock=c;
    syncLock(Date.now());
    if (lockClock) root.setHidden_(false);
  }

  function detach(slot) {
    try {slot.unmount();} catch (_) {get(slot.button,'removeFromSuperview');}
  }
  function clear() {for (const slot of slots) if (slot.clock()) detach(slot);}
  function update(transition=false) {
    if (!active || refreshing) return;
    refreshing=true;
    const started=Date.now();
    try {
      try { updateLock(); } catch (_) { clearLock();note('Große Uhr noch nicht verfügbar.'); }
      const locked=isLocked();
      const candidates=[];
      function consider(v) {
        if (!v || candidates.length>=6 || candidates.some(c=>same(c.v,v))) return;
        try {
          const c=usable(v);
          if (c) { if (locked) c.interactive=false; candidates.push(c); }
        } catch (_) { /* A retired label must not evict other visible clocks. */ }
      }
      // A native clock can remain attached even if a views() traversal races
      // a controller transition. Check existing attachments independently.
      for (const slot of slots) consider(slot.clock());
      for (const kind of clockTypes) {
        try {for (const v of views(kind)||[]) consider(v);} catch (_) {}
      }
      for (const slot of slots) {
        if (slot.clock() && !candidates.some(c=>same(c.v,slot.clock()))) detach(slot);
      }
      for (const c of candidates) {
        let slot=slots.find(s=>same(s.clock(),c.v)) || slots.find(s=>!s.clock());
        try {
          if (!slot) {slot=createSlot(slots.length);slots.push(slot);}
          slot.draw(c,Date.now(),transition);
        } catch (_) {
          if (slot) detach(slot);
          note('Statusleiste wird beim nächsten Wechsel erneut geprüft.');
        }
      }
    } catch (_) {note('Statusleiste nicht verfügbar.');}
    finally {
      refreshing=false;
      const now=Date.now();
      // Geometry discovery can span a tick during wake or an app switch.
      if (Math.floor(started/1000)!==Math.floor(now/1000)) syncFields(now);
    }
  }
  function schedule() {
    const id=++serial;
    if (!active) return;
    const now=Date.now();
    const next=seconds || lockClock?1002-now%1000:1000;
    after(Math.max(0.02,next/1000),()=>{
      if (id!==serial || !active) return;
      update();schedule();
    });
  }
  function changed() {
    if (pending || !active) return;
    pending=true;
    // A new bar may start with placeholder text, a zero frame or zero opacity.
    // Coalesce this run loop and let only the latest window change retry.
    // Keep these probes independent of the second-aligned clock timer.
    const id=++layoutSerial;
    for (const delay of [0,0.06,0.24]) {
      after(delay,()=>{
        if (!active || id!==layoutSerial) return;
        if (delay===0) pending=false;
        update(false);
      });
    }
  }
  function tapped(slot) {
    const now=Date.now();
    if (!slot.acceptsTap() || isLocked() || (now>=lastTap && now-lastTap<180)) return;
    lastTap=now;
    seconds=!seconds;
    update(true);schedule();
  }
  hook('UIRefreshControl',action,(obj,original)=>{
    const slot=slots[obj.tag()-tag];
    if (!active || !slot || !same(obj,slot.receiver)) return original();
    try {tapped(slot);} catch (_) {changed();}
  });
  for (const kind of [...clockTypes,...displays]) {
    try {hook(kind,'didMoveToWindow',(_,orig)=>{orig();changed();});} catch (_) {}
  }
  // Observe only clock classes. Publish :00 in the same UIKit update as
  // the minute. Never hook a generic UILabel or time formatter.
  for (const kind of [...clockTypes,...displays,'CSProminentTimeView']) {
    const status=clockTypes.includes(kind);
    for (const key of status?['setText:','setAttributedText:']:['setDate:','setDisplayDate:']) {
      if (!get(cls(kind),'instancesRespondToSelector:',key)) continue;
      try {
        hook(kind,key,(obj,orig)=>{
          orig();
          if (!active || refreshing) return;
          try {
            if (status) {
              const s=slots.find(slot=>same(slot.clock(),obj));
              if (s) s.sync(Date.now());
            } else if (lockClock && (same(obj,lockClock.clock) || same(obj,lockClock.host))) syncLock(Date.now());
          } catch (_) { changed(); }
        });
      } catch (_) { /* the second-aligned timer also checks the minute */ }
    }
  }
  onSwitch(on=>{
    if (active===!!on) return;
    active=!!on;
    if (!active) {++serial;++layoutSerial;++probe;probing=pending=false;clear();clearLock();return;}
    seconds=true;lastTap=-Infinity;
    update();schedule();
  });
  onPrefs(()=>{update();schedule();});
  update();schedule();
})();
