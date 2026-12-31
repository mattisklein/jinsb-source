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
    if (!o || (typeof o !== 'object' && typeof o !== 'function')) return null;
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
  function supports(obj, selector) {
    try { return !!obj && (typeof obj === 'object' || typeof obj === 'function') && !!obj.respondsToSelector_(selector); }
    catch (_) { return false; }
  }
  function display(value) {
    if (typeof value !== 'number' && typeof value !== 'string') return '';
    return String(value).trim();
  }
  function details(view) {
    const icon = get(view,'icon');
    if (!icon || get(icon,'isFolder') || get(icon,'isWidgetIcon')) return null;
    const app = get(icon,'application');
    const id = first(icon,['applicationBundleID','applicationBundleIdentifier','bundleIdentifier']) ||
      get(app,'bundleIdentifier') || get(view,'applicationBundleIdentifier');
    if (typeof id !== 'string' || !id) return null;
    const proxy = get(cls('LSApplicationProxy'),'applicationProxyForIdentifier:',id);
    const name = display(first(app,['displayName','localizedName']) || first(proxy,['localizedName','itemName']) ||
      get(icon,'displayName')) || id;
    const version = display(first(proxy,['shortVersionString','bundleShortVersionString']) || get(app,'shortVersionString'));
    const build = display(first(proxy,['bundleVersion','buildVersion']) || get(app,'bundleVersion'));
    const maker = display(first(proxy,['vendorName','artistName','sellerName']));
    const storeId = display(first(proxy,['itemID','storeItemIdentifier']));
    const storeURL = /^[1-9][0-9]{2,14}$/.test(storeId) ? 'https://apps.apple.com/app/id'+storeId : '';
    const badge = display(first(app,['badgeNumberOrString','badgeValue']) || first(icon,['badgeNumberOrString','badgeValue']));
    const kind = display(get(proxy,'applicationType'));
    const rows = [], sizes = [];
    let total = null, fraction = null;
    function add(label,value) {
      const shown = display(value);
      if (shown) rows.push([label,shown]);
    }
    add('Version',version);
    add('Build',build);
    add('Entwickler',maker);
    if (badge && badge !== '0') add('Kennzeichen',badge);
    if (enabled('storage')) {
      const usage = get(proxy,'diskUsage');
      const amount = (name, fallback) => {
        const val = get(usage,name);
        const value = val == null ? get(proxy,fallback) : val;
        return bytes(value) ? value : null;
      };
      const a=amount('staticUsage','staticDiskUsage'), b=amount('dynamicUsage','dynamicDiskUsage');
      const c=amount('cacheUsage','cacheDiskUsage');
      if (a !== null) sizes.push(['App-Größe',bytes(a)]);
      if (b !== null) sizes.push(['Dokumente & Daten',bytes(b)]);
      if (c !== null) sizes.push(['Cache',bytes(c)]);
      // Cached files can already be counted in dynamic usage.
      if (a !== null && b !== null && a+b>0) { total=bytes(a+b); fraction=a/(a+b); }
    }
    if (enabled('dates')) {
      add('Installiert',date(first(proxy,['installDate','installationDate'])));
      add('Aktualisiert',date(first(proxy,['lastUpdateDate','lastUpdatedDate'])));
    }
    if (enabled('technical')) {
      add('Mindest-iOS',first(proxy,['minimumSystemVersion','minimumOSVersion']));
      add('Kategorie',first(proxy,['genre','genreName']));
      add('App-Typ',kind==='System' ? 'System-App' : kind==='User' ? 'Benutzer-App' : kind);
      add('Team-ID',get(proxy,'teamID'));
      if (storeURL) add('App-Store-ID',storeId);
      add('SDK-Version',get(proxy,'sdkVersion'));
      const arch=get(proxy,'executableArchitectures');
      if (Array.isArray(arch)) add('Architektur',arch.filter(v=>typeof v==='string').join(', '));
    }
    const imageView = first(view,['iconImageView','imageView']);
    const image = get(imageView,'image') || get(cls('UIImage'),'_applicationIconImageForBundleIdentifier:format:scale:',id,2,typeof device === 'object' && device.scale || 2);
    return {id,name,version,build,maker,app,icon,storeURL,rows,sizes,total,fraction,badge,image};
  }
  function summary(info) {
    return [info.name,'Bundle-ID · '+info.id]
      .concat(info.rows.map(([k,v])=>k+' · '+v))
      .concat(info.total ? ['Speicher · '+info.total] : [])
      .concat(info.sizes.map(([k,v])=>k+' · '+v))
      .concat(info.storeURL ? [info.storeURL] : []).join('\n');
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
    if (!last) return;
    last.root.removeFromSuperview();
    for (const child of last.root.subviews() || []) child.removeFromSuperview();
    last.targets.clear();
  }
  function viewAt(parent,kind,frame) {
    const v = cls(kind).alloc().initWithFrame_(frame);
    parent.addSubview_(v);
    return v;
  }
  function round(view,r) {
    view.layer().setCornerRadius_(r);
    view.setClipsToBounds_(true);
  }
  function text(parent,title,frame,size,weight,tint,align) {
    const v = viewAt(parent,'UILabel',frame);
    v.setFont_(Font.systemFontOfSize_weight_(size,weight));
    v.setTextColor_(tint);
    v.setTextAlignment_(align || 0);
    v.setAdjustsFontSizeToFitWidth_(true);
    v.setMinimumScaleFactor_(0.68);
    v.setText_(title);
    return v;
  }
  function glyph(v,symbol,rect,color) {
    const g=viewAt(v,'UIImageView',rect);
    g.setImage_(cls('UIImage').systemImageNamed_(symbol));
    g.setTintColor_(color);
    g.setContentMode_(1);
    return g;
  }
  function targetFor(fn) {
    const tag=next++, obj=receiver(tag);
    card.targets.set(tag,{obj,fn});
    return obj;
  }
  function button(parent,frame,label,fn) {
    const b=viewAt(parent,'UIButton',frame);
    b.setAccessibilityLabel_(label);
    b.addTarget_action_forControlEvents_(targetFor(fn),ACTION,64);
    return b;
  }
  function status(message) {
    const c=card;
    if (!c || !c.subtitle) return;
    const revision=++c.revision;
    c.subtitle.setText_(message);
    after(1.6,()=>{ if (card===c && c.revision===revision) c.subtitle.setText_(c.defaultSubtitle); });
  }
  function copy(value,what) {
    cls('UIPasteboard').generalPasteboard().setString_(value);
    status(what+' kopiert');
  }
  function makePanel(parent,frame) {
    // Use UIKit's dynamic glass directly. Never stack a blur or opaque fill on it.
    const solid=pref('contrast')==='Hoher Kontrast';
    const effect=!solid && get(cls('UIGlassEffect'),'effectWithStyle:',0);
    if (effect) {
      const panel=viewAt(parent,'UIVisualEffectView',frame);
      try {
        panel.setEffect_(effect);
        const config=get(cls('UICornerConfiguration'),'capsuleConfigurationWithMaximumRadius:',34);
        if (config && supports(panel,'setCornerConfiguration:')) panel.setCornerConfiguration_(config);
        else round(panel,34);
        const content=panel.contentView();
        if (content) return {panel,content};
      } catch (_) {}
      panel.removeFromSuperview();
    }
    if (!solid) log('App-Infos: UIGlassEffect nicht verfügbar. Verwende Systemhintergrund.');
    const panel=viewAt(parent,'UIView',frame);
    round(panel,32);
    panel.setBackgroundColor_(Color.secondarySystemBackgroundColor());
    return {panel,content:panel};
  }
  function spring(view,path,from,to) {
    const a=get(cls('CASpringAnimation'),'animationWithKeyPath:',path);
    if (!a) return;
    a.setMass_(1); a.setStiffness_(370); a.setDamping_(32);
    a.setInitialVelocity_(1.9); a.setFromValue_(from); a.setToValue_(to);
    a.setDuration_(0.47);
    view.layer().addAnimation_forKey_(a,'appinfo.'+path);
  }
  function closeCard() {
    const c=card;
    if (!c || c.closing) return;
    if (!enabled('animate') || !c.panel) { dismiss(); return; }
    c.closing=true;
    try {
      const a=get(cls('CABasicAnimation'),'animationWithKeyPath:','transform.translation.y');
      if (!a) {dismiss();return;}
      a.setFromValue_(0); a.setToValue_(c.height+70); a.setDuration_(0.21);
      a.setRemovedOnCompletion_(false);
      a.setFillMode_('forwards');
      c.panel.layer().addAnimation_forKey_(a,'appinfo.down');
      after(0.21,()=>{if(card===c) dismiss();});
    } catch (_) {dismiss();}
  }
  function urlFor(info) {
    const u=info.storeURL || 'https://apps.apple.com/de/search?term='+encodeURIComponent(info.name);
    return get(cls('NSURL'),'URLWithString:',u);
  }
  function presentShare(info,win) {
    let host=get(win,'rootViewController');
    for (let i=0;host && i<6;i++) {
      const modal=get(host,'presentedViewController');
      if (!modal) break;
      host=modal;
    }
    const link=info.storeURL && urlFor(info);
    const Kind=cls('UIActivityViewController');
    if (!host || !Kind || !supports(host,'presentViewController:animated:completion:')) {
      status('Teilen ist hier nicht verfügbar'); return;
    }
    // Sharing is always completed by the user in the native share sheet.
    const share=Kind.alloc().initWithActivityItems_applicationActivities_([link || summary(info)], null);
    if (!share) {status('Teilen nicht verfügbar');return;}
    const pop=get(share,'popoverPresentationController');
    if (pop) {
      const v=host.view(), bounds=v.bounds();
      pop.setSourceView_(v);
      pop.setSourceRect_([bounds[2]/2,bounds[3]/2,1,1]);
    }
    dismiss();
    host.presentViewController_animated_completion_(share,true,null);
  }
  function actions(info,win) {
    const actions=[];
    const workspace=get(cls('LSApplicationWorkspace'),'defaultWorkspace');
    if (supports(workspace,'openApplicationWithBundleID:')) {
      actions.push(['Öffnen','arrow.up.forward.app','App öffnen',()=>{
        if (workspace.openApplicationWithBundleID_(info.id)) dismiss();
        else status('App konnte nicht geöffnet werden');
      }]);
    }
    if (supports(workspace,'openURL:') || supports(get(cls('UIApplication'),'sharedApplication'),'openURL:options:completionHandler:')) {
      actions.push([info.storeURL?'Store':'Suchen','bag',info.storeURL?'Im App Store öffnen':'Im App Store suchen',()=>{
        const url=urlFor(info);
        if (!url) {status('Kein Store-Link verfügbar');return;}
        if (supports(workspace,'openURL:') && workspace.openURL_(url)) {dismiss();return;}
        const app=get(cls('UIApplication'),'sharedApplication');
        if (supports(app,'openURL:options:completionHandler:')) {
          app.openURL_options_completionHandler_(url,{},null);
          dismiss();
        } else status('App Store nicht verfügbar');
      }]);
    }
    if (get(win,'rootViewController') && cls('UIActivityViewController')) {
      actions.push(['Teilen','square.and.arrow.up',info.storeURL?'App-Link teilen':'App-Infos teilen',()=>presentShare(info,win)]);
    }
    actions.push(['Kopieren','doc.on.doc','Alle Infos kopieren',()=>copy(summary(info),'App-Infos')]);
    return actions;
  }
  function show(view) {
    dismiss();
    const win=get(view,'window');
    if (!win || get(view,'isEditing') || get(view,'isHidden')) return;
    const info=details(view);
    if (!info) return;
    const bounds=win.bounds(), W=bounds[2], H=bounds[3];
    if (W<250 || H<230) return;
    const safe=get(win,'safeAreaInsets') || [0,0,0,0];
    const bottom=Math.max(14,safe[2]||0);
    const left=(safe[1]||0)+13, right=(safe[3]||0)+13;
    const width=Math.floor(Math.min(440,W-left-right));
    if (width<245) return;
    const usable=width-36;
    const ink=Color.labelColor(), secondary=Color.secondaryLabelColor();
    const accent=Color.systemBlueColor(), fill=Color.labelColor().colorWithAlphaComponent_(0.065);
    const menu=actions(info,win);
    const badgeOwner=[info.app,info.icon].find(o=>supports(o,'setBadgeValue:'));
    const clearBadge=!!(badgeOwner && info.badge && info.badge!=='0');
    // Keep the title & close target fixed. Only the detail area scrolls.
    const top=88, step=46;
    const stacked=(k,v)=>v.length>Math.floor((width-44)/17) || (width<340 && k.length>14);
    const extra=pairs=>pairs.reduce((a,[k,v])=>a+(stacked(k,v)?16:0),0);
    const memoryHeight=info.sizes.length ? 39 + (info.total ? 16 : 0) + step*info.sizes.length : 0;
    const rowsHeight=(info.rows.length + (clearBadge?1:0) + (info.storeURL?1:0) + (info.image?1:0))*step;
    const contentHeight=79+68+memoryHeight+rowsHeight+30+extra(info.sizes)+extra(info.rows);
    const height=Math.floor(Math.min(top+contentHeight, H-bottom-Math.max(safe[0]||0,14)-8,
      H>600 ? H*0.81 : H));
    if (height<top+80) return;
    if (!overlay) {
      overlay=cls('UIView').alloc().initWithFrame_(bounds);
      whenGone(overlay,'setHidden:',1);
      whenGone(overlay,'removeFromSuperview',0);
    }
    const root=overlay;
    root.setFrame_(bounds);
    root.setAutoresizingMask_(18);
    root.setAccessibilityViewIsModal_(true);
    root.setBackgroundColor_(Color.blackColor().colorWithAlphaComponent_(0.18));
    const c=card={root,targets:new Map(),revision:0,height};
    button(root,bounds,'Schließen',closeCard).setAutoresizingMask_(18);
    const {panel,content}=makePanel(root,[Math.floor(left+(W-left-right-width)/2),H-bottom-height,width,height]);
    c.panel=panel;
    content.setClipsToBounds_(true);
    panel.setAutoresizingMask_(13);
    const image=viewAt(content,'UIImageView',[19,19,53,53]);
    image.setContentMode_(1);
    image.setImage_(info.image || cls('UIImage').systemImageNamed_('info.circle.fill'));
    image.setTintColor_(accent);
    round(image,12);
    text(content,info.name,[85,19,width-146,30],22,0.31,ink);
    c.defaultSubtitle=info.maker || (info.version ? 'Version '+info.version : 'App-Infos');
    c.subtitle=text(content,c.defaultSubtitle,[85,48,width-146,20],14,0.03,secondary);
    const x=button(content,[width-61,20,46,46],'Schließen',closeCard);
    glyph(x,'xmark.circle.fill',[7,7,32,32],secondary);
    const swipe=cls('UISwipeGestureRecognizer').alloc().initWithTarget_action_(targetFor(closeCard),ACTION);
    swipe.setDirection_(8);
    const handle=viewAt(content,'UIView',[0,0,width-64,top]);
    handle.addGestureRecognizer_(swipe);
    const grab=viewAt(handle,'UIView',[width/2-17,7,34,4]);
    grab.setBackgroundColor_(Color.labelColor().colorWithAlphaComponent_(0.22));
    round(grab,2);
    const body=viewAt(content,'UIScrollView',[0,top,width,height-top]);
    body.setClipsToBounds_(true);
    body.setContentSize_([width,contentHeight]);
    body.setScrollEnabled_(height-top<contentHeight);
    body.setContentInsetAdjustmentBehavior_(2);
    get(body,'setDelaysContentTouches:',false);
    const pitch=(usable+8)/menu.length;
    menu.forEach(([title,symbol,label,fn],i)=>{
      const w=pitch-8;
      const b=button(body,[18+i*pitch,1,w,66],label,fn);
      b.setBackgroundColor_(fill);round(b,18);
      glyph(b,symbol,[(w-22)/2,10,22,22],accent);
      text(b,title,[3,37,w-6,19],12,0.16,ink,1);
    });
    let y=79;
    const bundle=button(body,[18,y,usable,60],'Bundle-ID kopieren',()=>copy(info.id,'Bundle-ID'));
    bundle.setAccessibilityValue_(info.id);
    round(bundle,16);
    bundle.setBackgroundColor_(fill);
    text(bundle,'Bundle-ID',[14,7,usable-53,18],12,0.16,secondary);
    const identifier=text(bundle,info.id,[14,24,usable-53,25],15,0.12,ink);
    identifier.setLineBreakMode_(5);
    glyph(bundle,'doc.on.doc',[usable-34,20,18,20],accent);
    y+=68;
    function line(label,value,custom,swatch) {
      const two=!custom && stacked(label,value);
      const rowHeight=step+(two?16:0);
      const b=button(body,[22,y,width-44,rowHeight],custom?label:label+' kopieren',custom || (()=>copy(label==='Kennzeichen' ? info.badge : value,label)));
      const w=width-44;
      const divider=viewAt(b,'UIView',[0,rowHeight-0.5,w,0.5]);
      divider.setBackgroundColor_(Color.separatorColor());
      divider.setUserInteractionEnabled_(false);
      if (!custom) b.setAccessibilityValue_(value);
      if (swatch) {
        const dot=viewAt(b,'UIView',[0,two?13:19,8,8]);
        dot.setBackgroundColor_(swatch);
        round(dot,4);
        dot.setUserInteractionEnabled_(false);
      }
      const inset=swatch?14:0;
      text(b,label,two?[inset,6,w-inset,21]:[inset,0,custom?w-26:w*0.49-inset,step],two?13:15,two?0.17:0.035,custom?accent:two?secondary:ink);
      const field=custom?null:text(b,value,two?[0,27,w,26]:[w*0.49+6,0,w*0.51-6,step],15,0.05,two?ink:secondary,two?0:2);
      if (custom) glyph(b,'chevron.right',[w-17,15,12,14],secondary);
      y+=rowHeight;
      return {field,button:b};
    }
    if (info.sizes.length) {
      text(body,'Speicher',[22,y+7,usable/2,30],17,0.28,ink);
      if (info.total) text(body,info.total,[width/2,y+7,usable/2-4,30],16,0.24,ink,2);
      y+=39;
      if (info.total) {
        const track=viewAt(body,'UIView',[22,y+2,width-44,7]);
        track.setBackgroundColor_(Color.systemTealColor());
        round(track,3.5);
        const appPart=viewAt(track,'UIView',[0,0,(width-44)*info.fraction,7]);
        appPart.setBackgroundColor_(accent);
        y+=16;
      }
      info.sizes.forEach(([k,v],i)=>{
        const swatch=info.total && i<2 ? (i?Color.systemTealColor():accent) : null;
        line(k,v,null,swatch);
      });
    }
    let badgeField=null;
    for (const [label,value] of info.rows) {
      const field=line(label,value);
      if (label==='Kennzeichen') badgeField=field;
    }
    if (info.storeURL) line('App-Link kopieren','',()=>copy(info.storeURL,'App-Link'));
    if (info.image) line('App-Icon kopieren','',()=>{
      cls('UIPasteboard').generalPasteboard().setImage_(info.image);
      status('App-Icon kopiert');
    });
    if (clearBadge) line('Kennzeichen entfernen','',()=>{
      if (!badgeField || !badgeOwner) return;
      badgeOwner.setBadgeValue_(null);
      const remaining=display(first(badgeOwner,['badgeNumberOrString','badgeValue']));
      if (remaining && remaining!=='0') { status('Kennzeichen unverändert'); return; }
      info.badge='0';
      const row=info.rows.find(([k])=>k==='Kennzeichen');
      if (row) row[1]='0';
      badgeField.field.setText_('0');
      badgeField.button.setAccessibilityValue_('0');
      status('Kennzeichen zurückgesetzt');
    });
    win.addSubview_(root);
    function checkSize() {
      if (card!==c) return;
      const b=win.bounds();
      if (b[2]!==W || b[3]!==H) dismiss();
      else after(0.65,checkSize);
    }
    after(0.65,checkSize);
    if (enabled('animate')) {
      try {
        spring(panel,'transform.translation.y',Math.min(170,height*0.29),0);
        spring(panel,'transform.scale',0.93,1);
      } catch (_) {log('App-Infos: Darstellung ohne Animation.');}
    }
  }
  function received(target, orig) {
    const tag=target.tag();
    if (!active || tag<BASE || tag>=next) return orig();
    try {
      const action=card && card.targets.get(tag);
      if (action && target.isEqual_(action.obj)) {
        if (!card.closing) {
          try { action.fn(); }
          catch (err) { status('Aktion nicht verfügbar');log('App-Infos: Aktion nicht verfügbar.'); }
        }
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
  log('App-Infos 0.2.1: '+bindings.size+' Wischgesten eingerichtet.');
})();
