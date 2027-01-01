// Download companion only. LiveContainer owns the native Updates tab.
(() => {
  'use strict';
  const actions = ['Auswählen', 'Quellen.dylib laden', 'Anleitung öffnen'];
  const links = [
    null,
    'https://raw.githubusercontent.com/mattisklein/jinsb-source/430bd2b13d458ebb9a1210d9ec6c314e7c5869e9/addons/Quellen/releases/0.1.0/Quellen.dylib',
    'https://github.com/mattisklein/jinsb-source/tree/main/addons/Quellen#einrichten'
  ];

  function selection() {
    const value = pref('action');
    const index = actions.indexOf(value);
    if (index >= 0) return index;
    if (value === 1 || value === '1') return 1;
    if (value === 2 || value === '2') return 2;
    return 0;
  }
  function openLink(address) {
    const url = cls('NSURL').URLWithString_(address);
    if (!url) return false;
    const workspace = cls('LSApplicationWorkspace');
    if (workspace) {
      try {
        const ws = workspace.defaultWorkspace();
        if (ws && ws.respondsToSelector_('openURL:') && ws.openURL_(url)) return true;
      } catch (_) {}
    }
    const app = cls('UIApplication').sharedApplication();
    if (!app || !app.respondsToSelector_('openURL:options:completionHandler:')) return false;
    app.openURL_options_completionHandler_(url, {}, null);
    return true;
  }

  // Never replay a previous download at startup or on reactivation.
  let enabled = true, previous = selection();
  onSwitch(on => { enabled = !!on; previous = selection(); });
  onPrefs(() => {
    const next = selection();
    if (next === previous) return;
    previous = next;
    if (!enabled || !next) return;
    if (typeof setPref === 'function') {
      try { setPref('action', actions[0]); previous = selection(); } catch (_) {}
    }
    try { if (openLink(links[next])) return; } catch (_) {}
    log('Quellen: Link konnte nicht geöffnet werden. Download unter github.com/mattisklein/jinsb-source/tree/main/addons/Quellen');
  });
})();
