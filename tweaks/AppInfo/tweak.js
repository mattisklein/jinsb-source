// App-Infos · io.github.mattisklein.appinfo
// All metadata queries concern only the icon the user swiped.
(function () {
  'use strict';
  const NAME = 'io.github.mattisklein.appinfo.up';
  const ACTION = 'updateCurrentPageDisplay';
  const BASE = 17341000;
  const bindings = new Map();
  let overlay = null;
  let active = true, next = BASE + 10, card = null, pending = false;
  const Color = cls('UIColor'), Font = cls('UIFont');
  function get(o, key, ...args) {
    if (!o || typeof o !== 'object') return null;
    try {
      return o.respondsToSelector_(key) ? o.call(key, ...args) : null;
    } catch (_) { return null; }
  }
  function first(o, names) {
    for (const name of names) {
      const v = get(o, name);
      if (v !== undefined && v !== null && v !== '') return v;
    }
    return null;
  }
  function enabled(name) {
    const value = pref(name);
    return value == null || !!value;
  }
  function bytes(value) {
    if (typeof value !== 'number' || !isFinite(value) || value < 0 || value > 1e15) return null;
    const units = ['B','KB','MB','GB','TB'];
    let i = 0;
    while (value >= 1000 && i < 4) { value /= 1000; i++; }
    return (value < 10 && i ? value.toFixed(1) : String(Math.round(value))).replace('.', ',') + ' ' + units[i];
  }
  function date(value) {
    if (!value) return null;
    const seconds = get(value, 'timeIntervalSince1970');
    if (typeof seconds !== 'number' || seconds <= 0) return null;
    const d = new Date(seconds * 1000);
    if (!isFinite(d.getTime())) return null;
    const pad = x => ('0' + x).slice(-2);
    return pad(d.getDate()) + '.' + pad(d.getMonth()+1) + '.' + d.getFullYear();
  }
  function details(view) {
    const icon = get(view, 'icon');
    if (!icon || get(icon, 'isFolder') || get(icon, 'isWidgetIcon')) return null;
    const app = get(icon, 'application');
    const id = first(icon, ['applicationBundleID','applicationBundleIdentifier','bundleIdentifier']) ||
      get(app, 'bundleIdentifier') || get(view, 'applicationBundleIdentifier');
    if (typeof id !== 'string' || !id) return null;
    const proxy = get(cls('LSApplicationProxy'), 'applicationProxyForIdentifier:', id);
    const name = first(app, ['displayName','localizedName']) || first(proxy, ['localizedName','itemName']) ||
      get(icon, 'displayName') || id;
    const version = first(proxy, ['shortVersionString','bundleShortVersionString']) || get(app,'shortVersionString');
    const build = first(proxy, ['bundleVersion','buildVersion']) || get(app,'bundleVersion');
    const rows = [];
    function add(label,value) {
      if (value != null && value !== '') rows.push([label, String(value)]);
    }
    add('Version', version);
    add('Build', build);
    if (enabled('storage')) {
      const usage = get(proxy,'diskUsage');
      const stat = (name, fallback) => {
        const val = get(usage,name);
        return bytes(val == null ? get(proxy,fallback) : val);
      };
      add('App-Größe', stat('staticUsage','staticDiskUsage'));
      add('Dokumente & Daten', stat('dynamicUsage','dynamicDiskUsage'));
      add('Cache', stat('cacheUsage','cacheDiskUsage'));
    }
    if (enabled('dates')) {
      add('Installiert',date(first(proxy,['installDate','installationDate'])));
      add('Aktualisiert',date(first(proxy,['lastUpdateDate','lastUpdatedDate'])));
    }
    const imageView = first(view,['iconImageView','imageView']);
    return { id, name:String(name), rows, image:get(imageView,'image') };
  }
  // UIKit target/action needs a native target. Detached page controls act only as
  // receivers of a parameterless action. Actual page controls always pass through.
  function receiver(tag) {
    const obj = cls('UIPageControl').alloc().initWithFrame_([0,0,0,0]);
    obj.setTag_(tag);
    return obj;
  }
  function dismiss() {
    const last = card;
    card = null;
    if (last) {
      last.root.removeFromSuperview();
      for (const child of last.root.subviews() || []) child.removeFromSuperview();
    }
  }
  function viewAt(parent, kind, frame) {
    const v = cls(kind).alloc().initWithFrame_(frame);
    parent.addSubview_(v);
    return v;
  }
  function round(view, r) {
    view.layer().setCornerRadius_(r);
    view.setClipsToBounds_(true);
  }
  function text(parent, title, frame, size, weight, tint, align) {
    const v = viewAt(parent,'UILabel',frame);
    v.setFont_(Font.systemFontOfSize_weight_(size,weight));
    v.setTextColor_(tint);
    v.setTextAlignment_(align || 0);
    v.setAdjustsFontSizeToFitWidth_(true);
    v.setMinimumScaleFactor_(0.68);
    v.setText_(title);
    return v;
  }
  function button(parent, frame, dest, label) {
    const b = viewAt(parent,'UIButton',frame);
    b.setAccessibilityLabel_(label);
    b.addTarget_action_forControlEvents_(dest,ACTION,64);
    return b;
  }
  function show(view) {
    dismiss();
    const win = get(view,'window');
    if (!win || get(view,'isEditing') || get(view,'isHidden')) return;
    const info = details(view);
    if (!info) return;
    const bounds = win.bounds(), W = bounds[2], H = bounds[3];
    if (W < 240 || H < 230) return;
    const bottom = Math.max(12,(get(win,'safeAreaInsets') || [0,0,0,0])[2] || 0);
    const width = Math.min(425,W-24);
    const height = 152+info.rows.length*36;
    const shown = Math.min(height,H-bottom-20);
    if (!overlay) {
      overlay = cls('UIView').alloc().initWithFrame_(bounds);
      whenGone(overlay,'setHidden:',1);
      whenGone(overlay,'removeFromSuperview',0);
    }
    const root = overlay;
    root.setFrame_(bounds);
    root.setAutoresizingMask_(18);
    root.setAccessibilityViewIsModal_(true);
    const close = receiver(BASE), copy = receiver(BASE+1);
    card = {root,close,copy,win,id:info.id};
    const ink = Color.labelColor(), secondary = Color.secondaryLabelColor();
    const blue = Color.systemBlueColor();
    root.setBackgroundColor_(Color.blackColor().colorWithAlphaComponent_(0.28));
    button(root,bounds,close,'Schließen').setAutoresizingMask_(18);
    const panel = viewAt(root,'UIView',[(W-width)/2,H-bottom-shown,width,shown]);
    panel.setAutoresizingMask_(13);
    // Keep the entire sheet reachable after a rotation by dismissing it.
    function checkSize() {
      if (!card || card.caption !== caption) return;
      const b = win.bounds();
      if (b[2] !== W || b[3] !== H) dismiss();
      else after(0.65,checkSize);
    }
    round(panel,26);
    panel.setBackgroundColor_(Color.secondarySystemBackgroundColor());
    {
      const fx = get(cls('UIBlurEffect'),'effectWithStyle:',8);
      if (fx) {
        const blur = viewAt(panel,'UIVisualEffectView',[0,0,width,shown]);
        blur.setEffect_(fx);
        blur.setUserInteractionEnabled_(false);
        panel.setBackgroundColor_(Color.secondarySystemBackgroundColor().colorWithAlphaComponent_(0.7));
      }
    }
    const body = viewAt(panel,'UIScrollView',[0,0,width,shown]);
    body.setContentSize_([width,height]);
    body.setScrollEnabled_(height > shown);
    body.setContentInsetAdjustmentBehavior_(2);
    const image = viewAt(body,'UIImageView',[18,17,48,48]);
    image.setContentMode_(1);
    image.setImage_(info.image || cls('UIImage').systemImageNamed_('info.circle.fill'));
    image.setTintColor_(blue);
    round(image,11);
    text(body,info.name,[78,15,width-139,29],21,0.3,ink);
    text(body,'App-Infos',[78,42,width-139,21],14,0,secondary);
    const x = button(body,[width-56,18,42,42],close,'Schließen');
    x.setImage_forState_(cls('UIImage').systemImageNamed_('xmark.circle.fill'),0);
    x.setTintColor_(secondary);
    const group = viewAt(body,'UIView',[14,79,width-28,height-93]);
    round(group,16);
    group.setBackgroundColor_(Color.systemBackgroundColor().colorWithAlphaComponent_(0.84));
    const w=width-28;
    const copyButton = button(group,[0,0,w,58],copy,'Bundle-ID kopieren');
    const caption = text(copyButton,'Bundle-ID kopieren',[14,6,w-54,18],12,0.18,secondary);
    card.caption = caption;
    text(copyButton,info.id,[14,23,w-54,25],15,0.12,blue);
    const glyph = viewAt(copyButton,'UIImageView',[w-34,18,19,21]);
    glyph.setImage_(cls('UIImage').systemImageNamed_('doc.on.doc'));
    glyph.setTintColor_(blue);
    glyph.setContentMode_(1);
    info.rows.forEach((row,i)=>{
      const y = 58+36*i;
      viewAt(group,'UIView',[14,y,w-28,0.5]).setBackgroundColor_(Color.separatorColor());
      text(group,row[0],[14,y,0.57*w-16,36],15,0,ink);
      text(group,row[1],[0.57*w,y,0.43*w-14,36],15,0,secondary,2);
    });
    win.addSubview_(root);
    after(0.65,checkSize);
    const anim = enabled('animate') && get(cls('CABasicAnimation'),'animationWithKeyPath:','transform.translation.y');
    if (anim) {
      anim.setFromValue_(36);
      anim.setToValue_(0);
      anim.setDuration_(0.2);
      panel.layer().addAnimation_forKey_(anim,'appinfo.enter');
    }
  }
  function received(target, orig) {
    const tag=target.tag();
    if (!active || tag<BASE || tag>=next) return orig();
    try {
      if (card && tag===BASE && target.isEqual_(card.close)) { dismiss(); return; }
      if (card && tag===BASE+1 && target.isEqual_(card.copy)) {
        cls('UIPasteboard').generalPasteboard().setString_(card.id);
        card.caption.setText_('Bundle-ID kopiert');
        return;
      }
      const entry=bindings.get(tag);
      if (!entry || !target.isEqual_(entry.receiver)) return orig();
      const v=entry.swipe.view();
      if (v && entry.swipe.state()===3) {
        after(0.01,()=>{
          if (!active || bindings.get(tag)!==entry) return;
          try { show(v); } catch(e) { dismiss(); log('App-Infos: Ansicht nicht verfügbar.',String(e)); }
        });
      }
    } catch (e) { dismiss(); log('App-Infos: Karte konnte nicht geöffnet werden.',String(e)); }
  }
  function attach(v) {
    const gestures=v.gestureRecognizers() || [];
    for (const old of gestures) {
      if (get(old,'name')!==NAME) continue;
      if (get(old,'isEnabled')) return;
      v.removeGestureRecognizer_(old);
    }
    const tag=next++, target=receiver(tag);
    const swipe=cls('UISwipeGestureRecognizer').alloc().initWithTarget_action_(target,ACTION);
    swipe.setName_(NAME);
    swipe.setDirection_(4);
    swipe.setCancelsTouchesInView_(true);
    swipe.setDelaysTouchesBegan_(false);
    swipe.setDelaysTouchesEnded_(false);
    bindings.set(tag,{receiver:target,swipe});
    whenGone(swipe,'setEnabled:',0);
    v.addGestureRecognizer_(swipe);
  }
  function scan() {
    if (!active) return;
    for (const [key,item] of bindings) if (!item.swipe.view()) bindings.delete(key);
    let skipped=0;
    for (const v of views('SBIconView')) {
      try { attach(v); } catch (e) { if (!skipped++) log('App-Infos: Symbol übersprungen.',String(e)); }
    }
  }
  function schedule() {
    if (!active || pending) return;
    pending=true;
    after(0.35,()=>{ pending=false;scan(); });
  }
  function clear() {
    dismiss();
    for (const item of bindings.values()) {
      const v=item.swipe.view();
      item.swipe.setEnabled_(false);
      if (v) v.removeGestureRecognizer_(item.swipe);
    }
    bindings.clear();
  }
  if (!hook('UIPageControl',ACTION,received)) {
    log('App-Infos: Der Gestenempfänger ist auf diesem System nicht verfügbar.');
    return;
  }
  const updates=hook('SBIconView','setIcon:',(v,orig,icon)=>{orig(icon);schedule();});
  if (!updates) every(12,()=>{if(active)scan();});
  onSwitch(on=>{ active=!!on;if(active)scan();else clear(); });
  onPrefs(dismiss);
  scan();
  log('App-Infos 0.1.0: '+bindings.size+' Wischgesten eingerichtet.');
})();
