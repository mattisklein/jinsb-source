// CineShift · native fullscreen video in Quiche Browser
(() => {
  'use strict';
  function ask(obj, selector, ...args) {
    try { return obj && obj.respondsToSelector_(selector) ? obj.call(selector, ...args) : null; }
    catch (_) { return null; }
  }
  const app = ask(cls('UIApplication'), 'sharedApplication');
  const geometry = cls('UIWindowSceneGeometryPreferencesIOS');
  if (!app || !geometry) {
    log('CineShift: iOS unterstützt die Drehung einzelner Fenster hier nicht.');
    return;
  }
  const portrait = 1 << 1, islandLeft = 1 << 3, islandRight = 1 << 4;
  const landscape = islandLeft | islandRight;
  const same = (a,b) => !!a && !!b && (a === b || !!ask(a,'isEqual:',b));
  const visible = v => !!v && !ask(v,'isHidden') && ask(v,'alpha') > 0.02;
  const covers = (a,b) => Array.isArray(a) && Array.isArray(b) && b[2] > 0 && b[3] > 0 &&
    a[2] >= b[2]*0.94 && a[3] >= b[3]*0.94;
  const orientation = scene => ask(ask(scene,'effectiveGeometry'),'interfaceOrientation') ||
    ask(scene,'interfaceOrientation');

  function windows() {
    // WebKit can present the movie in another window of the same scene.
    const all = ask(ask(app,'connectedScenes'),'allObjects');
    const result = [];
    if (Array.isArray(all)) {
      for (const scene of all) {
        if (ask(scene,'activationState') !== 0) continue;
        const list = ask(scene,'windows');
        if (Array.isArray(list)) result.push(...list);
      }
    }
    return result.length ? result : ask(app,'windows') || [];
  }

  function avScene() {
    // AVKit may only be loaded after the first video starts.
    const full = cls('AVFullScreenViewController'), player = cls('AVPlayerViewController');
    if (!full && !player) return null;
    const list = windows();
    for (let i=list.length-1; i>=0; i--) {
      const win = list[i], scene = ask(win,'windowScene');
      if (!visible(win) || ask(scene,'activationState') !== 0) continue;
      const bounds = ask(win,'bounds');
      const space = ask(ask(scene,'effectiveGeometry'),'coordinateSpace') || ask(scene,'coordinateSpace');
      if (!covers(bounds,ask(space,'bounds'))) continue;
      const root = ask(win,'rootViewController');
      // A child in a normal browser window may just be an inline movie.
      const raised = ask(win,'windowLevel') > 0;
      for (let top=root, depth=0; top && depth<8; top=ask(top,'presentedViewController'), depth++) {
        const queue = [top];
        for (let n=0; n<queue.length && n<12; n++) {
          const vc = queue[n];
          if (ask(vc,'isBeingDismissed') || ask(vc,'isPictureInPictureActive')) continue;
          const view = ask(vc,'viewIfLoaded');
          if (!visible(view) || !same(ask(view,'window'),win) || !covers(ask(view,'bounds'),bounds)) continue;
          const fullscreen = full && ask(vc,'isKindOfClass:',full);
          const movie = player && ask(vc,'isKindOfClass:',player);
          if (fullscreen || (movie && (vc === root || depth > 0 || raised))) return scene;
          if (depth > 0 || raised) {
            const children = ask(vc,'childViewControllers') || [];
            for (let j=0; j<children.length && queue.length<12; j++) queue.push(children[j]);
          }
        }
      }
    }
    return null;
  }

  // Some versions of WebKit present video without an AVPlayerViewController.
  // Only inspect presentation flags. Never read a URL, page or video content.
  let pages = [], refresh = 0;
  const off = v => v === false || v === 0;
  function webScene() {
    if (typeof views !== 'function' || !cls('WKWebView')) return null;
    // Enumerating the entire view hierarchy on every tick is expensive.
    if (refresh <= 0) {
      refresh = 5;
      try { pages = (views('WKWebView') || []).filter(v => visible(v) && ask(v,'window')); }
      catch (_) { pages = []; }
    }
    refresh--;
    for (const page of pages) {
      const win = ask(page,'window'), scene = ask(win,'windowScene');
      if (!visible(win) || !visible(page) || ask(scene,'activationState') !== 0) continue;
      // An open presentation may also mean PiP or an arbitrary HTML element.
      // A missing selector returns null and must never count as a negative.
      if (off(ask(page,'_allMediaPresentationsClosed')) &&
          off(ask(page,'_isShowingVideoPictureInPicture')) &&
          off(ask(page,'_isInFullscreen')) && ask(page,'fullscreenState') === 0) return scene;
    }
    return null;
  }

  function request(scene,mask) {
    try {
      if (!scene.respondsToSelector_('requestGeometryUpdateWithPreferences:errorHandler:')) return;
      const prefs = geometry.alloc().initWithInterfaceOrientations_(mask);
      if (prefs) scene.requestGeometryUpdateWithPreferences_errorHandler_(prefs,null);
    } catch (_) { log('CineShift: Quiche konnte die Drehung nicht anfordern.'); }
  }

  let active = true, session = null, cancel = null, interval = 0;
  let phone = null;
  function stopSensor() {
    if (phone) ask(phone,'endGeneratingDeviceOrientationNotifications');
    phone = null;
  }

  function videoMask(s) {
    const mode = pref('playback');
    if (mode !== 'Mitdrehen') {
      stopSensor();
      if (mode === 'Insel links') return islandLeft;
      if (mode === 'Insel rechts') return islandRight;
      // The default path does not depend on rotation notifications.
      return landscape;
    }
    if (!phone) {
      phone = ask(cls('UIDevice'),'currentDevice');
      ask(phone,'beginGeneratingDeviceOrientationNotifications');
    }
    const value = ask(phone,'orientation');
    const mask = value === 1 || value === 3 || value === 4 ? 1 << value : 0;
    const stable = mask === s.sample;
    s.sample = mask;
    return stable ? mask : 0;
  }

  function align(s,mask) {
    if (!mask) return;
    if (s.target !== mask) {
      s.target = mask;
      s.attempts = s.wait = 0;
    }
    // UIKit accepts the request asynchronously. Check the actual result,
    // allowing time for rotation and retrying once after a transition.
    const current = orientation(s.scene);
    if (current && (mask & (1 << current))) {
      s.attempts = s.wait = 0;
      return;
    }
    if (s.wait > 0) { s.wait--; return; }
    if (s.attempts >= 2) return;
    request(s.scene,mask);
    s.attempts++;
    s.wait = 3;
  }

  function update() {
    if (session && ask(session.scene,'activationState') === -1) {
      stopSensor();
      session = null;
    }
    if (ask(app,'applicationState') !== 0 ||
        (session && ask(session.scene,'activationState') !== 0)) {
      stopSensor();
      pages = [];
      refresh = 0;
      return;
    }
    const av = avScene();
    if (av) { pages = []; refresh = 0; }
    const scene = av || webScene();
    if (scene) {
      if (!session || !same(scene,session.scene)) session = {scene};
      session.missing = 0;
      align(session,videoMask(session));
      return;
    }
    if (!session || ++session.missing < 2) return; // tolerate a short gap while rotating
    stopSensor();
    // Always return to portrait, even if the player was already landscape on
    // entry. Briefly watch for a delayed rotation after the dismiss animation.
    align(session,portrait);
    if (session.missing >= 10) session = null;
  }

  function schedule() {
    const next = !active ? 0 : session ? 0.18 : 0.45;
    if (interval === next) return;
    if (cancel) cancel();
    interval = next;
    cancel = next ? every(next,tick) : null;
  }
  function tick() {
    if (!active) return;
    try { update(); }
    catch (_) { stopSensor(); log('CineShift: Player vorübergehend nicht verfügbar.'); }
    schedule();
  }
  onPrefs(() => {
    if (session) { session.sample = 0; session.target = 0; }
    tick();
  });
  onSwitch(on => {
    active = !!on;
    if (active) { tick(); return; }
    stopSensor();
    pages = [];
    refresh = 0;
    if (session && ask(app,'applicationState') === 0 && ask(session.scene,'activationState') === 0)
      request(session.scene,portrait);
    session = null;
    schedule();
  });
  tick();
})();
