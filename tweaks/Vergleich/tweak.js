// Vergleich · two user-selected, displayed photos. No library, files or snapshots.
(() => {
  'use strict';
  if (cls('NSBundle').mainBundle().bundleIdentifier() !== 'com.apple.mobileslideshow') return;

  const app = cls('UIApplication').sharedApplication();
  const color = cls('UIColor'), font = cls('UIFont'), imageClass = cls('UIImageView');
  const action = 'updateCurrentPageDisplay';
  const actions = new Map(), pictures = [], panes = [];
  const white = color.whiteColor(), gold = color.systemYellowColor();
  const black = color.blackColor(), shade = white.colorWithAlphaComponent_(0.13);
  const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
  const same = (a, b) => !!a && !!b && a.isEqual_(b);
  let tag = 17369000, enabled = true, host = null, root = null;
  let geometry = '', size, zoom, x, y, readout, notice = '', sequence = 0, offerPaste = false;

  function foreground() {
    if (!enabled || app.applicationState() !== 0) return null;
    const window = app.keyWindow() || (app.windows() || []).find(w => w.isKeyWindow());
    if (!window || window.isHidden() || window.windowLevel() !== 0) return null;
    return window;
  }

  function picture(image) {
    if (!image) return null;
    const [iw,ih] = image.size();
    if (!(iw >= 96 && ih >= 96) || !isFinite(iw+ih)) return null;
    return {image,ratio:iw/ih};
  }
  // Inspect only the center of the current window on an explicit tap. Reject
  // thumbnails, obscured content, loading transitions and offscreen neighbors.
  // Never search the photo library or capture the screen as a fallback.
  function displayedPhoto() {
    const {w,h} = size, center = [w/2,h/2];
    let remaining = 110;
    function inspect(v, depth) {
      if (--remaining < 0 || depth > 42) return false;
      if (same(v,root) || v.isHidden() || v.alpha() < 0.03) return null;
      const rect = v.convertRect_toView_(v.bounds(),host);
      if (!rect || rect.length !== 4 || !rect.every(Number.isFinite)) return null;
      const [l,t,width,height] = rect;
      if (l > center[0] || t > center[1] || l+width < center[0] || t+height < center[1]) return null;
      if (v.alpha() < 0.95 || v.isKindOfClass_(cls('UIControl'))) return false;
      const children = v.subviews() || [];
      for (let i=children.length-1;i>=0;i--) {
        const hit = inspect(children[i],depth+1);
        // false means another layer covers the center. Don't look behind it.
        if (hit !== null) return hit;
      }
      if (v.isKindOfClass_(imageClass)) {
        const area = Math.min(width,w)*Math.min(height,h);
        if (width < w*0.32 || height < h*0.21 || area < w*h*0.23 ||
            Math.abs(l+width/2-center[0]) > w*0.13 || Math.abs(t+height/2-center[1]) > h*0.16 ||
            width > w*1.12 || height > h*1.12) return false;
        return picture(v.image()) || false;
      }
      const bg = v.backgroundColor();
      if (bg && !same(bg,color.clearColor())) return false;
      return null;
    }
    return inspect(host,0);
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
  // with this UI revision, and pass unrelated page-control actions through.
  function target(fn) {
    const obj = view(null,'UIPageControl',[0,0,0,0]);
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
    ++sequence;
    pictures.length = 0;
    geometry = notice = '';
    offerPaste = false;
    if (root) root.removeFromSuperview();
    empty();
    host = null;
  }
  function clear() {
    pictures.length = 0;
    notice = '';
    offerPaste = false;
    render();
  }
  function keep(index) {
    const winner = pictures[index];
    pictures.length = 0;
    pictures.push(winner);
    render();
  }
  function choose(fromPasteboard) {
    if (!same(host,foreground())) return stop();
    let candidate = null;
    try {
      // Only a dedicated, explicit button tap can request an image. No polling,
      // availability check, clipboard write or other pasteboard types.
      if (fromPasteboard === true) candidate = picture(cls('UIPasteboard').generalPasteboard().image());
      else candidate = displayedPhoto();
    } catch (_) {}
    if (!candidate || (pictures.length && same(candidate.image,pictures[0].image))) {
      offerPaste = !candidate || fromPasteboard === true;
      notice = candidate ? 'Bitte ein anderes Foto öffnen' :
        fromPasteboard ? 'Kein kopiertes Foto verfügbar' : 'Kein Einzelbild erkannt';
      render();
      if (offerPaste) return;
      const id = sequence;
      after(2.8,()=>{ if (sequence===id && host) { notice=''; render(); } });
      return;
    }
    notice = '';
    offerPaste = false;
    pictures.push(candidate);
    reset();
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
    const {w,h,top,bottom,right}=size;
    const pinned=!!pictures.length;
    const row=pinned?212:124;
    const width=offerPaste?Math.min(302,w-size.left-right-20):row;
    const height=offerPaste?154:52;
    const y0=clamp(top+55,top,h-bottom-height-8);
    root.setFrame_([w-right-width-10,y0,width,height]);
    root.setAccessibilityViewIsModal_(false);
    root.setBackgroundColor_(black.colorWithAlphaComponent_(0.82));
    round(root,26);
    const left=width-row;
    if (pinned && (!offerPaste || left>=51)) {
      const thumb=view(root,'UIImageView',[left+7,7,38,38]);
      thumb.setImage_(pictures[0].image);
      thumb.setContentMode_(2);
      round(thumb,19);
    }
    if (pinned) button([left+163,4,44,44],'Auswahl verwerfen','×',clear);
    button([left+(pinned?51:4),4,pinned?108:116,44],pinned?'Foto B wählen':'Foto A wählen',
      pinned?'B wählen':'A wählen',()=>choose(false),gold);
    if (offerPaste) {
      button([left>=51?5:left+4,4,44,44],'Hinweis schließen','⌄',()=>{
        offerPaste=false;notice='';render();
      });
      text(root,[7,54,width-14,21],notice,15,white);
      text(root,[7,76,width-14,21],'Fotos → Teilen → Foto kopieren',14,white);
      button([8,102,width-16,44],'Kopiertes Foto einsetzen','Kopiertes Foto einsetzen',()=>choose(true),gold);
    } else if (notice) {
      root.setClipsToBounds_(false);
      const messageWidth=Math.min(300,w-size.left-right-20);
      const msg=text(root,[width-messageWidth,57,messageWidth,34],notice,14,white);
      msg.setBackgroundColor_(black.colorWithAlphaComponent_(0.9));
      round(msg,15);
    }
  }
  function render() {
    ++sequence;
    empty();
    if (pictures.length===2) comparison();
    else picker();
  }
  function refresh() {
    if (!enabled) return;
    try {
      // A transient system prompt can make Photos inactive without leaving it.
      if (app.applicationState()===1) return;
      const win=foreground();
      if (!win) { if (host) stop(); return; }
      if (host && !same(win,host)) stop();
      const [, ,w,h]=win.bounds();
      const insets=win.safeAreaInsets() || [0,0,0,0];
      const [top,left,bottom,right]=insets.map(v=>Math.max(4,Number(v)||0));
      if (w-left-right<245 || h-top-bottom<204) { if (host) stop(); return; }
      if (!root) {
        root=view(null,'UIView',[0,0,0,0]);
        whenGone(root,'setHidden:',1);
        whenGone(root,'removeFromSuperview',0);
      }
      host=win;
      const current=[w,h,top,left,bottom,right].join(',');
      if (current!==geometry) {
        size={w,h,top,left,bottom,right};
        render();
        geometry=current;
      }
      if (!same(root.superview(),host)) host.addSubview_(root);
    } catch (_) {
      stop();
      log('Vergleich: Oberfläche derzeit nicht verfügbar.');
    }
  }
  if (!hook('UIPageControl',action,(obj,original)=>{
    const callback=actions.get(obj.tag());
    if (!enabled || !callback || !same(obj,callback.obj)) return original();
    try { callback.fn(); } catch (_) { stop(); log('Vergleich: Ansicht geschlossen.'); }
  })) return;
  onSwitch(on=>{ enabled=!!on; if (enabled) refresh(); else stop(); });
  every(1,refresh);
  refresh();
})();
