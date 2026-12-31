// Vergleich · explicitly pasted photos. No library, files or snapshots.
(() => {
  'use strict';
  const color = cls('UIColor'), font = cls('UIFont');
  const action = 'endRefreshing';
  const actions = new Map(), pictures = [], panes = [];
  const white = color.whiteColor(), gold = color.systemYellowColor();
  const black = color.blackColor(), shade = white.colorWithAlphaComponent_(0.13);
  const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
  const same = (a, b) => !!a && !!b && a.isEqual_(b);
  let tag = 17369000, enabled = true, host = null, root = null;
  let geometry = '', size, zoom, x, y, readout, notice = '', expires = 0;

  let badge=null, receiver=null;
  function locked() {
    try {
      const clsLock=cls('SBLockScreenManager');
      return !!(clsLock && clsLock.sharedInstance().isUILocked());
    } catch (_) {return true;}
  }

  function picture(image) {
    if (!image) return null;
    const [iw,ih] = image.size();
    if (!(iw >= 96 && ih >= 96) || !isFinite(iw+ih)) return null;
    return {image,ratio:iw/ih};
  }
  function view(parent,kind,frame) {
    const v = cls(kind).alloc().initWithFrame_(frame);
    if (parent) parent.addSubview_(v);
    return v;
  }
  function round(v,r) {
    v.layer().setCornerRadius_(r);
    v.setClipsToBounds_(true);
  }
  function text(parent,frame,value,pt,tint) {
    const l = view(parent,'UILabel',frame);
    l.setTextAlignment_(1);
    l.setTextColor_(tint);
    l.setFont_(font.systemFontOfSize_weight_(pt,0.28));
    l.setAdjustsFontSizeToFitWidth_(true);
    l.setMinimumScaleFactor_(0.65);
    l.setText_(value);
    return l;
  }
  // UIKit target/action keeps its receiver weakly. Keep the receiver alive
  // with this UI revision, and pass unrelated refresh-control actions through.
  function target(fn) {
    const obj = view(null,'UIRefreshControl',[0,0,0,0]);
    obj.setTag_(++tag);
    actions.set(tag,{obj,fn});
    return obj;
  }
  function button(frame,label,title,fn,tint) {
    const b = view(root,'UIButton',frame);
    b.setAccessibilityLabel_(label);
    b.setBackgroundColor_(shade);
    round(b,Math.min(frame[3]/2,22));
    text(b,[4,0,frame[2]-8,frame[3]],title,16,tint || white);
    b.addTarget_action_forControlEvents_(target(fn),action,64);
    return b;
  }
  function bind(v,kind,fn) {
    const receiver = target(() => fn(g));
    const g = cls(kind).alloc().initWithTarget_action_(receiver,action);
    v.addGestureRecognizer_(g);
    return g;
  }
  function empty() {
    actions.clear();
    panes.length = 0;
    readout = null;
    if (root) for (const child of root.subviews() || []) child.removeFromSuperview();
  }
  function stop() {
    pictures.length = 0;
    geometry = notice = '';

    if (root) root.removeFromSuperview();
    empty();
    host = null;
  }
  function clear() { stop(); }
  function keep(index) {
    const winner=pictures[index];
    pictures.length=0;
    pictures.push(winner);
    expires=Date.now()+120000;
    notice='A gemerkt · Kopiere nun B in Fotos';
    render();
  }
  function choose() {
    if (!enabled || !host || locked()) return stop();
    const board=cls('UIPasteboard').generalPasteboard();
    const number=board.numberOfItems();
    const max=pictures.length ? 1 : 2;
    if (number>max) {notice=max===1?'Bitte nur ein Foto kopieren':'Bitte höchstens zwei Fotos kopieren';render();return;}
    const images=number===2 ? board.images() : [board.image()];
    const picks=(images || []).map(picture).filter(Boolean);
    if (!picks.length || (number===2 && picks.length!==2)) {
      notice='Keine passenden Bilder kopiert';
    } else if (pictures.length && same(pictures[0].image,picks[0].image)) {
      notice='Kopiere ein anderes Bild für B';
    } else {
      pictures.push(...picks);
      notice='A gemerkt · Kopiere nun B in Fotos';
      expires=Date.now()+120000;
      reset();
    }
    render();
  }
  function reset() { zoom = 1; x = y = 0; }

  // Store one magnification and one pair of normalized offsets for the pair.
  // Each image has its own aspect-fit dimensions. Short axes stay centered.
  function update() {
    for (const p of panes) {
      const w=p.iw*zoom, h=p.ih*zoom;
      p.image.setFrame_([(p.w-w)/2+x*Math.max(0,w-p.w)/2,
        (p.h-h)/2+y*Math.max(0,h-p.h)/2,w,h]);
    }
    readout.setText_(zoom.toFixed(1).replace('.',',')+'×');
  }
  function gestures(p) {
    let drag, start;
    const pan = bind(p.box,'UIPanGestureRecognizer',g=>{
      const state=g.state();
      if (state===1) drag={x,y};
      if (!drag || (state!==2 && state!==3)) return;
      const [dx,dy]=g.translationInView_(p.box);
      const rw=p.iw*zoom-p.w, rh=p.ih*zoom-p.h;
      if (rw>0) x=clamp(drag.x+2*dx/rw,-1,1);
      if (rh>0) y=clamp(drag.y+2*dy/rh,-1,1);
      update();
    });
    pan.setMaximumNumberOfTouches_(1);
    // Keep the detail under the gesture's midpoint when scaling.
    function anchor(g) {
      const [cx,cy]=g.locationInView_(p.box);
      return {z:zoom,x,y,cx:cx-p.w/2,cy:cy-p.h/2};
    }
    function magnify(a,z) {
      zoom=clamp(z,1,8);
      function offset(pos,focus,base,viewport) {
        const before=Math.max(0,base*a.z-viewport), after=base*zoom-viewport;
        if (after<=0) return 0;
        return clamp((2*focus*(1-zoom/a.z)+pos*before*zoom/a.z)/after,-1,1);
      }
      x=offset(a.x,a.cx,p.iw,p.w);
      y=offset(a.y,a.cy,p.ih,p.h);
      update();
    }
    bind(p.box,'UIPinchGestureRecognizer',g=>{
      const state=g.state();
      if (state===1) start=anchor(g);
      if (start && (state===2 || state===3)) magnify(start,start.z*g.scale());
    });
    bind(p.box,'UITapGestureRecognizer',g=>{
      if (g.state()===3) magnify(anchor(g),zoom>1 ? 1 : 3);
    }).setNumberOfTapsRequired_(2);
  }

  function comparison() {
    const {w,h,top,bottom,left,right}=size;
    const bw=(w-left-right-24)/2, bh=h-top-bottom-122;
    root.setFrame_([0,0,w,h]);
    round(root,0);
    root.setBackgroundColor_(black);
    root.setAccessibilityViewIsModal_(true);
    button([left+8,top,44,44],'Vergleich schließen','×',clear);
    button([w-right-65,top,57,44],'Zoom zurücksetzen','1×',()=>{reset();update();});
    text(root,[left+62,top,w-left-right-124,25],'Vergleich',18,white);
    readout=text(root,[left+62,top+24,w-left-right-124,19],'',13,gold);
    pictures.forEach((pic,i)=>{
      const l=left+8+i*(bw+8);
      const box=view(root,'UIView',[l,top+52,bw,bh]);
      box.setBackgroundColor_(white.colorWithAlphaComponent_(0.07));
      round(box,14);
      const iw=Math.min(bw,bh*pic.ratio);
      const image=view(box,'UIImageView',[0,0,iw,iw/pic.ratio]);
      image.setImage_(pic.image);
      image.setContentMode_(1);
      const p={box,image,w:bw,h:bh,iw,ih:iw/pic.ratio};
      panes.push(p);
      gestures(p);
      const letter=i?'B':'A';
      button([l,top+bh+63,bw,48],'Foto '+letter+' für nächste Runde behalten',
        '☆  '+letter+' behalten',()=>keep(i),gold);
    });
    update();
  }

  function picker() {
    const {w,h,top,bottom}=size;
    const width=Math.min(w-22,360);
    root.setFrame_([(w-width)/2,top+9,width,128]);
    root.setBackgroundColor_(black.colorWithAlphaComponent_(0.93));
    root.setAccessibilityViewIsModal_(false);
    round(root,23);
    text(root,[13,8,width-73,27],pictures.length?'Foto A ausgewählt':'Fotovergleich',17,white);
    text(root,[12,35,width-24,24],notice || 'Fotos → Teilen → Fotos kopieren',14,white);
    button([width-51,3,44,44],'Auswahl verwerfen','×',clear);
    button([12,67,width-24,48],'Kopierte Fotos einsetzen',pictures.length?'Foto B einsetzen':'Kopierte Fotos einsetzen',choose,gold);
  }
  function render() {
    empty();
    if (pictures.length===2) comparison();
    else picker();
  }
  function refresh() {
    if (!enabled) return;
    if (locked()) { if(host)stop(); if(badge && badge.superview())badge.removeFromSuperview(); return; }
    if (host && Date.now()>expires) stop();
    let icon=null;
    for (const v of views('SBIconView') || []) {
      try {
        const i=v.icon();
        if (!i || !i.respondsToSelector_('applicationBundleID') ||
            i.applicationBundleID()!=='com.apple.mobileslideshow' ||
            !v.window() || v.isHidden() || v.isEditing()) continue;
        const rect=v.convertRect_toView_(v.bounds(),v.window()), b=v.window().bounds();
        if (rect[0]+rect[2]/2<0 || rect[0]+rect[2]/2>b[2] || rect[1]+rect[3]/2<0 || rect[1]+rect[3]/2>b[3]) continue;
        icon=v;break;
      } catch (_) {}
    }
    if (!badge && icon) {
      badge=view(null,'UIButton',[0,0,31,26]);
      badge.setAccessibilityLabel_('Fotovergleich öffnen');
      badge.setBackgroundColor_(black.colorWithAlphaComponent_(0.9));
      round(badge,12);
      text(badge,[0,0,31,26],'A/B',12,white);
      receiver=view(null,'UIRefreshControl',[0,0,0,0]); receiver.setTag_(17368999);
      badge.addTarget_action_forControlEvents_(receiver,action,64);
      whenGone(badge,'removeFromSuperview',0);
    }
    if (badge && !same(badge.superview(),icon)) {
      if (badge.superview()) badge.removeFromSuperview();
      if (icon) icon.addSubview_(badge);
    }
    if (icon && !same(badge.superview(),icon)) return;
    if (icon) badge.setFrame_([Math.max(0,icon.bounds()[2]-31),0,31,26]);
    if (!host) return;
    if (host.isHidden()) return stop();
    const [, ,w,h]=host.bounds(), insets=host.safeAreaInsets() || [0,0,0,0];
    const [top,left,bottom,right]=insets.map(v=>Math.max(4,Number(v)||0));
    if (w-left-right<245 || h-top-bottom<204) return stop();
    const current=[w,h,top,left,bottom,right].join(',');
    if (current!==geometry) {
      size={w,h,top,left,bottom,right};
      render(); geometry=current;
    }
    if (!same(root.superview(),host)) host.addSubview_(root);
  }
  function open() {
    if (locked() || !badge.superview()) return;
    if (host) {stop();return;}
    if (!root) {
      root=view(null,'UIView',[0,0,0,0]);
      whenGone(root,'setHidden:',1);
      whenGone(root,'removeFromSuperview',0);
    }
    expires=Date.now()+120000;
    host=badge.superview().window(); refresh();
  }
  if (!hook('UIRefreshControl',action,(obj,original)=>{
    if (!enabled) return original();
    try {
      if (same(obj,receiver)) return open();
      const entry=actions.get(obj.tag());
      if (!entry || !same(obj,entry.obj)) return original();
      if (locked()) return stop();
      expires=Date.now()+120000;
      entry.fn();
    } catch (_) {stop(); log('Vergleich: Bitte erneut öffnen.');}
  })) return;
  onSwitch(on=>{
    enabled=!!on;
    if (!enabled) {stop();if(badge)badge.removeFromSuperview();}
    else refresh();
  });
  function check() {
    try { refresh(); }
    catch (_) { stop(); }
  }
  every(1,check);
  check();
})();
