// Wieder da — retain only two local navigation positions. No Spotify links,
// player commands, track data or disk storage. Native playback controls stay free.
(() => {
  'use strict';
  const app = cls('UIApplication').sharedApplication();
  const same = (a,b) => a===b || !!(a && b && a.isEqual_(b));
  const tag = 17347800, action = 'endRefreshing';
  const name = 'io.github.mattisklein.wiederda.hold';
  const miniID = /mini[ _.-]?player|now[ _.-]?playing[ _.-]?(?:bar|widget)|playback[ _.-]?bar/i;
  const play = /^(?:play|pause|abspielen|pausieren|wiedergabe(?: pausieren)?|fortsetzen)$/i;
  const Table = cls('UITableViewCell'), Collection = cls('UICollectionViewCell');
  const controller = cls('UIViewController');
  let enabled=true, origin=null, discovery=null, bar=null, hold=null, message=null, back=null;
  let stop, serial=0, toastID=0, busy=false, warned=false;

  function visible(v,win) {
    if (!v || !same(win,v.window())) return false;
    for (let p=v, i=0; p && i<18; p=p.superview(),i++)
      if (p.isHidden() || p.alpha()<0.1) return false;
    return true;
  }
  function miniPlayer() {
    // Match a compact bottom bar with an explicit accessibility identifier
    // or a play/pause button plus text. Exclude track rows and tab buttons.
    for (const kind of ['UIButton','UIControl','UILabel']) {
      for (const v of views(kind)) {
        const explicit=miniID.test(v.accessibilityIdentifier() || '');
        if (!explicit && !(kind==='UIButton' && play.test(v.accessibilityLabel() || v.currentTitle() || ''))) continue;
        const win=v.window();
        if (!win || !win.isKeyWindow() || !visible(v,win)) continue;
        const [, ,W,H]=win.bounds();
        let candidate=null;
        for (let p=v, i=0; p && i<10; p=p.superview(),i++) {
          if (p.isKindOfClass_(Table) || p.isKindOfClass_(Collection) || p.isKindOfClass_(cls('UITabBar'))) {
            candidate=null; break;
          }
          const [x,y,w,h]=p.convertRect_toView_(p.bounds(),win);
          if (!candidate && w>=W*0.68 && h>=38 && h<=100 && x>=-1 &&
              y>H*0.54 && y+h<=H+1 && p.isUserInteractionEnabled()) {
            const hasTitle=explicit || miniID.test(p.accessibilityIdentifier() || '') ||
              views('UILabel').some(l=>l!==v && l.text() && l.isDescendantOfView_(p) && !l.isHidden());
            if (hasTitle) candidate=p;
          }
        }
        if (candidate) return candidate;
      }
    }
    return null;
  }
  function listView(win) {
    const [, ,W,H]=win.bounds();
    let result=null, area=0;
    for (const kind of ['UICollectionView','UITableView','UIScrollView']) {
      for (const list of views(kind)) {
        const [,,w,h]=list.bounds();
        if (w*h<=area || w<W*0.65 || h<H*0.29 || !visible(list,win)) continue;
        const [x,y]=list.convertRect_toView_([0,0,w,h],win);
        if (x>=W || x+w<0 || y>=H || y+h<0) continue;
        result=list; area=w*h;
      }
      if (result) break;
    }
    return result;
  }
  // Prefer UIKit's responder chain to guessing Spotify's class names.
  function capture(win) {
    const list=listView(win);
    if (!list || list.isDragging() || list.isDecelerating()) return null;
    for (let p=list,i=0; p && i<40; p=p.nextResponder(),i++) {
      if (!p.isKindOfClass_(controller)) continue;
      const nav=p.navigationController();
      if (!nav || nav.transitionCoordinator() || nav.presentedViewController()) continue;
      const stack=nav.viewControllers(), top=nav.topViewController();
      if (!stack.length || !same(top,stack[stack.length-1]) || top.presentedViewController() ||
          !list.isDescendantOfView_(top.view())) continue;
      const tabs=nav.tabBarController(), tab=tabs && tabs.selectedViewController();
      return {win,list,nav,tabs,tab,stack,top,offset:list.contentOffset().slice()};
    }
    return null;
  }
  function playlist(place) {
    const pattern=/\b(?:playlist|wiedergabeliste)\b/i;
    if (pattern.test(place.list.accessibilityIdentifier() || '')) return true;
    for (const kind of ['UIButton','UILabel']) {
      for (const v of views(kind)) {
        const text=kind==='UIButton' ? v.accessibilityLabel() : v.text();
        if (!/^(?:playlist|wiedergabeliste)(?:$|\s*·| bearbeiten| verwalten)|^edit playlist$|^in dieser playlist suchen$/i.test(text || '')) continue;
        if (visible(v,place.win) && v.isDescendantOfView_(place.top.view())) return true;
      }
    }
    return false;
  }
  const contains = (a,b) => a.length>=b.length && b.every((v,i)=>same(v,a[i]));
  const at = (a,b) => a && b && same(a.nav,b.nav) && same(a.top,b.top) && same(a.list,b.list);
  function offset(place) {
    const list=place.list;
    if (!same(list.window(),place.win) || list.isDragging() || list.isDecelerating()) return;
    const inset=list.adjustedContentInset(), max=list.contentSize()[1] - list.bounds()[3] + inset[2];
    list.setContentOffset_animated_([place.offset[0],Math.max(-inset[0],Math.min(place.offset[1],max))],false);
  }
  function jump(current, target, returning) {
    if (!same(current.win,target.win) || !same(current.tabs,target.tabs)) return false;
    const actual=current.nav.viewControllers();
    if (actual.length!==current.stack.length || !contains(actual,current.stack)) return false;
    if (same(current.nav,target.nav)) {
      if (!returning && contains(actual,target.stack) && actual.length>target.stack.length) {
        current.nav.popToViewController_animated_(target.top,false);
      } else if (returning && contains(target.stack,actual) && target.stack.length>actual.length) {
        // Only reattach controllers that were just popped by this exact round trip.
        if (target.stack.slice(actual.length).some(c=>c.parentViewController() || c.presentedViewController())) return false;
        current.nav.setViewControllers_animated_(target.stack,false);
      } else return false;
    } else {
      const tabs=current.tabs;
      if (!tabs || same(current.tab,target.tab) || !same(tabs.selectedViewController(),current.tab) ||
          !tabs.viewControllers().some(t=>same(t,target.tab)) ||
          !same(target.nav.topViewController(),target.top) ||
          target.nav.transitionCoordinator() || target.nav.presentedViewController()) return false;
      tabs.setSelectedViewController_(target.tab);
    }
    if (!same(target.nav.topViewController(),target.top) ||
        (target.tabs && !same(target.tabs.selectedViewController(),target.tab))) return false;
    const id=++serial;
    busy=true;
    after(0.16,()=>{
      if (!enabled || serial!==id) return;
      busy=false;
      try {
        if (same(target.nav.topViewController(),target.top)) offset(target);
        update();
      } catch (_) { reset(); }
    });
    return true;
  }
  function toast(text) {
    if (!bar || !bar.window()) return;
    const win=bar.window(), [x,y,w]=bar.convertRect_toView_(bar.bounds(),win);
    if (!message) {
      message=cls('UILabel').alloc().initWithFrame_([0,0,1,1]);
      message.setFont_(cls('UIFont').systemFontOfSize_weight_(14,0.35));
      message.setTextAlignment_(1);
      message.setTextColor_(cls('UIColor').whiteColor());
      message.setBackgroundColor_(cls('UIColor').blackColor().colorWithAlphaComponent_(0.92));
      message.setClipsToBounds_(true);
      message.layer().setCornerRadius_(14);
      message.setUserInteractionEnabled_(false);
      message.setAdjustsFontSizeToFitWidth_(true);
      whenGone(message,'setHidden:',1);
    }
    message.setFrame_([x+6,y-42,w-12,35]);
    message.setText_(text);
    win.addSubview_(message);
    const id=++toastID;
    after(2.2,()=>{ if (toastID===id) message.removeFromSuperview(); });
  }
  function press(returning) {
    if (!bar || busy || app.applicationState()!==0) return;
    const current=capture(bar.window());
    if (!current) { toast('Keine stabile Listenansicht erkannt'); return; }
    if (returning) {
      if (!discovery || !at(current,origin)) return;
      if (!jump(current,discovery,true)) toast('Ansicht nicht mehr verfügbar');
      else toast('Zurück bei der Entdeckung');
      discovery=null; back.removeFromSuperview();
      return;
    }
    if (!origin || at(current,origin)) {
      if (discovery) return;
      origin=current; origin.manual=true;
      toast('Position gemerkt');
    } else if (jump(current,origin,false)) {
      discovery=current;
    } else {
      toast('Frühere Ansicht nicht mehr verfügbar');
      origin=null; discovery=null;
    }
  }

  // Unique, otherwise detached UIKit targets. No UIPageControl target is
  // shared with Zeitfenster. Unrelated refresh controls always run normally.
  function receiver(n) {
    const r=cls('UIRefreshControl').alloc().init();
    r.setTag_(tag+n); return r;
  }
  const longTarget=receiver(1), backTarget=receiver(2);
  if (!hook('UIRefreshControl',action,(target,original)=>{
    if (!enabled) return original();
    const held=same(target,longTarget);
    if (!held && !same(target,backTarget)) return original();
    if (held && (!hold || hold.state()!==1 || !bar ||
        hold.locationInView_(bar)[0] > bar.bounds()[2]-96)) return;
    const id=serial;
    after(0.01,()=>{
      try { if (enabled && id===serial) press(!held); }
      catch (_) { reset(); }
    });
  })) return;
  function detach() {
    if (bar && hold) bar.removeGestureRecognizer_(hold);
    if (back) back.removeFromSuperview();
    bar=null;
  }
  function bind(v) {
    detach();
    if (!v) return;
    if (!hold) {
      hold=cls('UILongPressGestureRecognizer').alloc().initWithTarget_action_(longTarget,action);
      hold.setName_(name);
      hold.setMinimumPressDuration_(0.6);
      hold.setCancelsTouchesInView_(false);
      hold.setDelaysTouchesBegan_(false);
      hold.setDelaysTouchesEnded_(false);
      whenGone(hold,'setEnabled:',0);
      back=cls('UIButton').alloc().initWithFrame_([0,0,1,1]);
      back.setBackgroundColor_(cls('UIColor').blackColor().colorWithAlphaComponent_(0.95));
      back.setTitleColor_forState_(cls('UIColor').systemGreenColor(),0);
      back.setTitle_forState_('Zur Entdeckung',0);
      back.titleLabel().setFont_(cls('UIFont').systemFontOfSize_weight_(14,0.45));
      back.titleLabel().setAdjustsFontSizeToFitWidth_(true);
      back.layer().setCornerRadius_(13);
      back.addTarget_action_forControlEvents_(backTarget,action,64);
      whenGone(back,'setHidden:',1);
    }
    bar=v;
    bar.addGestureRecognizer_(hold);
  }
  function reset() {
    ++serial; ++toastID; busy=false;
    detach(); origin=null; discovery=null;
    if (message) message.removeFromSuperview();
  }
  function update() {
    try {
      if (!enabled || busy) return;
      const next = app.applicationState()===0 ? miniPlayer() : null;
      if (!same(next,bar)) bind(next);
      if (!bar) return;
      const place=capture(bar.window());
      if (!place) return;
      if (discovery && !at(place,origin)) discovery=null;
      if (discovery) {
        const [, ,w,h]=bar.bounds();
        back.setFrame_([6,(h-36)/2,Math.min(w-108,166),36]);
        if (!same(back.superview(),bar)) bar.addSubview_(back);
      } else {
        back.removeFromSuperview();
        if (pref('automatic')!==false && (!origin || (!origin.manual && at(place,origin))) &&
            (at(place,origin) || playlist(place))) origin=place;
      }
    } catch (e) {
      reset();
      if (!warned) { warned=true; log('Wieder da: Listenansicht nicht erkannt.',String(e)); }
    }
  }
  onSwitch(on=>{
    enabled=!!on;
    if (stop) { stop(); stop=null; }
    reset();
    if (enabled) { update(); stop=every(0.9,update); }
  });
  onPrefs(()=>{ reset();update(); });
  update(); stop=every(0.9,update);
})();
