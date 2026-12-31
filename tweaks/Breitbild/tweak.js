// Breitbild · Quiche only. Ask UIKit to rotate the presenting scene, never the system.
(() => {
  'use strict';
  function ask(obj, name, ...args) {
    try { return obj && obj.respondsToSelector_(name) ? obj.call(name, ...args) : null; }
    catch (_) { return null; }
  }
  const app = ask(cls('UIApplication'), 'sharedApplication');
  const phone = ask(cls('UIDevice'), 'currentDevice');
  const Geometry = cls('UIWindowSceneGeometryPreferencesIOS');
  if (!app || !phone || !Geometry) {
    log('Breitbild: Die Ausrichtung einer einzelnen Szene ist nicht verfügbar.');
    return;
  }
  const same = (a,b) => !!a && !!b && (a === b || !!ask(a,'isEqual:',b));
  const usable = o => o === 1 || o === 3 || o === 4;
  const direction = scene => ask(ask(scene,'effectiveGeometry'),'interfaceOrientation') || ask(scene,'interfaceOrientation');
  const visible = v => !!v && !ask(v,'isHidden') && ask(v,'alpha') > 0.02;
  const covers = (a,b) => Array.isArray(a) && Array.isArray(b) && b[2]>0 && b[3]>0 &&
    a[2]>=b[2]*0.94 && a[3]>=b[3]*0.94;
  // Restrict inspection to controllers that have already presented a view.
  // Never cause a hidden player to load or read anything about the video itself.
  function findPlayer() {
    const kinds = ['AVFullScreenViewController','AVPlayerViewController'].map(k=>cls(k)).filter(Boolean);
    if (!kinds.length) return null;
    const windows = (ask(app,'windows') || []).slice();
    // In a browser the player can live in its own window, including one
    // created before the host's UIKit controllers have been presented.
    const extra = typeof views==='function' ? views('UIWindow') || [] : [];
    for (const w of extra) if (!windows.some(a=>same(a,w))) windows.push(w);
    for (let i=windows.length-1;i>=0;i--) {
      const win=windows[i];
      if (!visible(win)) continue;
      const scene=ask(win,'windowScene');
      if (ask(scene,'activationState')!==0) continue;
      const bounds=ask(win,'bounds');
      if (!covers(bounds,ask(ask(scene,'coordinateSpace'),'bounds'))) continue;
      let top=ask(win,'rootViewController');
      for (let p=0;top && p<8;p++) {
        const modal=ask(top,'presentedViewController');
        if (!modal) break;
        top=modal;
      }
      const pending=[top];
      for (let count=0;pending.length && count<10;count++) {
        const vc=pending.shift();
        if (!vc || ask(vc,'isBeingDismissed')) continue;
        const v=ask(vc,'viewIfLoaded');
        if (!visible(v) || !covers(ask(v,'bounds'),bounds) || !same(ask(v,'window'),win)) continue;
        if (kinds.some(k=>ask(vc,'isKindOfClass:',k)) && !ask(vc,'isPictureInPictureActive')) return scene;
        // Inline AVKit children of the browser do not count as a presentation.
        if (ask(top,'presentingViewController')) {
          const children=ask(vc,'childViewControllers') || [];
          for (let j=0;j<children.length && pending.length<10;j++) pending.push(children[j]);
        }
      }
    }
    return null;
  }
  function request(scene,mask) {
    try {
      if (!scene.respondsToSelector_('requestGeometryUpdateWithPreferences:errorHandler:')) return false;
      const prefs=Geometry.alloc().initWithInterfaceOrientations_(mask);
      if (!prefs) return false;
      scene.requestGeometryUpdateWithPreferences_errorHandler_(prefs,null);
      return true;
    } catch (_) { return false; }
  }
  let active=true, session=null, cancel=null;
  function end() {
    const s=session;
    session=null;
    if (!s) return;
    if (s.listening) ask(phone,'endGeneratingDeviceOrientationNotifications');
    if (s.requested && ask(s.scene,'activationState')!==-1) request(s.scene,1<<s.previous);
  }
  function update() {
    if (ask(app,'applicationState')!==0) { end(); return; }
    const scene=findPlayer();
    if (!scene) {
      // Ignore one transient layout gap while UIKit is rotating.
      if (session && ++session.missing>=2) end();
      return;
    }
    if (session && !same(scene,session.scene)) end();
    if (!session) {
      const previous=direction(scene);
      if (!usable(previous)) return;
      const listening=!!phone.respondsToSelector_('beginGeneratingDeviceOrientationNotifications');
      if (listening) phone.beginGeneratingDeviceOrientationNotifications();
      session={scene,previous,listening,requested:false,missing:0,last:0,candidate:0};
    }
    const s=session;
    s.missing=0;
    const physical=ask(phone,'orientation');
    // UIDevice landscape left maps to UIInterfaceOrientation landscape right:
    // numeric values coincide (3 to 3, 4 to 4). UIKit masks are 1 << value.
    const landscape=pref('mode')==='Direkt quer';
    const target=landscape && physical!==3 && physical!==4 ? 24 : usable(physical) ? 1<<physical : 0;
    if (!target || target!==s.candidate) { s.candidate=target; return; }
    if (target===s.last) return;
    s.last=target;
    const current=direction(scene);
    if (usable(current) && (target & (1<<current))) return;
    if (request(scene,target)) s.requested=true;
    else log('Breitbild: Quiche kann diese Drehung nicht anfordern.');
  }
  function tick() {
    if (!active) return;
    const before=!!session;
    try { update(); } catch (_) { end(); log('Breitbild: Player nicht verfügbar.'); }
    if (before!==!!session) reschedule();
  }
  function reschedule() {
    if (cancel) cancel();
    cancel=active ? every(session?0.27:0.85,tick) : null;
  }
  onSwitch(on=>{
    active=!!on;
    if (!active) end();
    reschedule();
    if (active) tick();
  });
  onPrefs(()=>{ if (session) { session.last=0; session.candidate=0; } });
  reschedule();
  tick();
})();
