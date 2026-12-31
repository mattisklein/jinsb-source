// OrbitDock 0.1.1 — lay out the existing dock icons, keeping SpringBoard in
// charge of launching, editing, badges and the user's order.
(() => {
  'use strict';
  if (device.duo || /^iPad/.test(device.model)) return;

  const panName = 'io.github.mattisklein.orbitdock.pan';
  const upName = 'io.github.mattisklein.appinfo.up';
  const clamp = (x, lo, hi) => Math.max(lo, Math.min(hi, x));
  const wrap = (x, n) => (x % n + n) % n;
  const supports = (obj, sel) => !!obj && obj.respondsToSelector_(sel);
  const same = (a, b) => !!a && !!b && a.isEqual_(b);
  const ui = cls('UIView');
  let active = true;
  let dock = null;
  let lastMessage = '';
  let receiver;
  let panAvailable = false;

  function report(message) {
    if (message === lastMessage) return;
    lastMessage = message;
    log('OrbitDock: ' + message);
  }

  function settings() {
    const styles = ['Rad', 'Linear', 'Cover Flow'];
    const choice = pref('style');
    const motion = pref('momentum');
    return {
      slots: clamp(Math.round(Number(pref('capacity')) || 8), 4, 10),
      style: styles.includes(choice) ? choice : styles[Number(choice)] || 'Rad',
      momentum: motion == null || !!motion
    };
  }
  let options = settings();

  // Only grow a verified 1 × N grid. In particular, never resize a Home
  // Screen page, a folder, the floating dock, or another tweak's layout.
  function longAxis(pair) {
    if (!Array.isArray(pair) || pair.length !== 2) return -1;
    if (pair[0] === 1 && pair[1] > 1) return 1;
    if (pair[1] === 1 && pair[0] > 1) return 0;
    return -1;
  }

  function relayout(list, count) {
    if (supports(list, 'setVisibleColumnRange:visibleRowRange:')) {
      list.setVisibleColumnRange_visibleRowRange_([0, count], [0, 1]);
    }
    if (supports(list, 'setIconsNeedLayout')) list.setIconsNeedLayout();
    if (supports(list, 'layoutIconsNow')) list.layoutIconsNow();
    else list.setNeedsLayout();
  }

  function resize(s, desired) {
    const list = s.list, model = s.model;
    const grid = model.gridSize(), axis = longAxis(grid);
    const previous = model.maxNumberOfIcons();
    if (axis < 0 || grid[axis] !== previous || (previous !== 4 && previous !== s.capacity)) {
      throw Error('Unbekanntes Dock-Raster. Bitte andere Dock-Tweaks abschalten.');
    }
    const used = supports(model, 'numberOfIcons') ? model.numberOfIcons() : list.icons().length;
    if (!Number.isInteger(used) || used > previous || used < 0) throw Error('Belegung unklar');
    const count = Math.max(desired, used);
    const layouts = [list.layout().layoutConfiguration()];
    const provider = supports(list, 'layoutProvider') && list.layoutProvider();
    if (provider && supports(provider, 'layoutForIconLocation:')) {
      const layout = provider.layoutForIconLocation_(list.iconLocation());
      const extra = layout && layout.layoutConfiguration();
      if (extra && !same(extra, layouts[0])) layouts.push(extra);
    }

    const edits = [];
    for (const cfg of layouts) {
      for (const direction of ['Portrait', 'Landscape']) {
        const dims = ['Columns', 'Rows'].map(key => cfg.call('numberOf' + direction + key));
        const i = longAxis(dims);
        if (i < 0) throw Error('Nicht unterstützte Dock-Ausrichtung');
        const from = dims[i];
        if (from === count) continue;
        if (from !== 4 && from !== s.capacity) throw Error('Ein anderes Layout ist aktiv');
        const setter = 'setNumberOf' + direction + (i ? 'Rows:' : 'Columns:');
        if (!supports(cfg, setter)) throw Error('Dock-Layout nicht einstellbar');
        edits.push({cfg, setter, from});
      }
    }
    if (count === previous && !edits.length) {
      s.capacity = count;
      return;
    }
    if (previous !== count && !supports(model, 'setGridSize:')) throw Error('Dock-Größe nicht einstellbar');
    const changed = [];
    try {
      for (const edit of edits) {
        changed.push(edit);
        edit.cfg.call(edit.setter, count);
      }
      if (previous !== count) {
        const next = grid.slice();
        next[axis] = count;
        model.setGridSize_(next);
      }
      relayout(list, count);
      if (model.maxNumberOfIcons() !== count) throw Error('Dock hat die Änderung verworfen');
      s.capacity = count;
    } catch (err) {
      if (previous !== count) model.setGridSize_(grid);
      for (const e of changed.reverse()) e.cfg.call(e.setter, e.from);
      relayout(list, previous);
      throw err;
    }
  }

  // Some iOS builds use a temporary 4-slot layout during drag and drop.
  // Match its capacity only for copies of the verified, active dock model.
  function copyDock(model, original) {
    const duplicate = original();
    const s = dock;
    if (!active || !s || s.capacity <= 4 || !duplicate || !same(s.model, model)) return duplicate;
    try {
      if (!same(model, duplicate) && duplicate.maxNumberOfIcons() === 4 &&
          model.maxNumberOfIcons() === s.capacity && supports(duplicate, 'setGridSize:')) {
        const grid = duplicate.gridSize(), axis = longAxis(grid);
        if (axis >= 0 && grid[axis] === 4) {
          const next = grid.slice();
          next[axis] = s.capacity;
          duplicate.setGridSize_(next);
        }
      }
    } catch (err) { report('Vorschau beim Verschieben: ' + err); }
    return duplicate;
  }

  // A continuous offset in icon widths keeps the centre stable across the seam.
  // Fewer than six icons form a centred row without duplicates.
  function projection(distance, width, side, style) {
    const d = Math.abs(distance);
    const edge = clamp((2.79 - d) / .55, 0, 1);
    let x = width * .19 * distance, y = 0, tilt = 0, sx = 1, sy = 1;
    if (style === 'Rad') {
      const a = .49 * distance;
      x = width * .423 * Math.sin(a);
      y = width * (.14 * (1 - Math.cos(a)) - .026);
      tilt = .18 * distance;
      sx = sy = 1.07 - .12 * d;
    } else if (style === 'Cover Flow') {
      const t = Math.tanh(1.65 * distance);
      x = width * (.145 * distance + .071 * t);
      sy = 1.10 - .21 * Math.abs(t);
      sx = sy * (1 - .34 * Math.abs(t));
      tilt = -.08 * t;
    }
    const factor = Math.min(1, width * .164 / side) * edge;
    const cos = Math.cos(tilt) * factor, sin = Math.sin(tilt) * factor;
    return {x, y, affine: [cos * sx, sin * sx, -sin * sy, cos * sy, 0, 0]};
  }

  function position(s, offset, animated) {
    const n = s.tiles.length;
    if (!n) return;
    const scrolling = n > 5 && !!s.pan && !s.editing;
    const next = [];
    for (let i = 0; i < n; i++) {
      const item = s.tiles[i];
      const d = scrolling ? wrap(i - offset + n / 2, n) - n / 2 : i - (n - 1) / 2;
      if (s.editing || (n > 5 && !s.pan)) {
        const k = Math.min(1, .9 * s.width / (n * item.side));
        next.push({item, d, x: d * s.width / n, y: 0, affine: [k, 0, 0, k, 0, 0]});
      } else {
        next.push({item, d, ...projection(d, s.width, item.side, options.style)});
      }
    }

    // Hide the tail before moving it across the seam. This keeps it from
    // flying across the other icons during a UIKit snap animation.
    for (const p of next) {
      const item = p.item;
      p.hidden = scrolling && Math.abs(p.d) >= 2.79;
      if (p.hidden || Math.abs(item.last - p.d) > 3) {
        if (!item.hidden) item.view.setHidden_(true);
        item.hidden = true;
      }
      // Move a returning icon to its entrance edge before the snap begins.
      // UIKit would otherwise animate across the whole row from its old side.
      if (animated && item.hidden && !p.hidden) {
        const edge = projection(Math.sign(p.d) * 2.73, s.width, item.side, options.style);
        item.view.setCenter_([s.mid + edge.x, item.center[1] + edge.y]);
        item.view.setTransform_(edge.affine);
      }
    }
    if (animated) {
      ui.beginAnimations_context_('OrbitDock.snap', null);
      ui.setAnimationBeginsFromCurrentState_(true);
      ui.setAnimationDuration_(.23);
      ui.setAnimationCurve_(2);
    }
    try {
      for (const p of next) {
        const item = p.item;
        item.last = p.d;
        if (p.hidden) continue;
        item.position = [s.mid + p.x, item.center[1] + p.y];
        item.view.setCenter_(item.position);
        item.view.setTransform_(p.affine);
        if (item.hidden) {
          item.view.setHidden_(false);
          item.hidden = false;
        }
      }
    } finally {
      if (animated) ui.commitAnimations();
    }
    s.offset = offset;
  }

  function drag(s) {
    const pan = s.pan;
    if (!pan || s.editing || s.tiles.length < 6) return;
    const status = pan.state();
    const [dx, dy] = pan.translationInView_(s.list);
    if (status === 1) {
      s.origin = s.offset;
      s.dragging = Math.abs(dx) >= Math.abs(dy);
    }
    if (!s.dragging) return;
    const delta = Math.max(1, s.width * .19);
    const value = s.origin - dx / delta;
    if (status === 1 || status === 2) {
      position(s, value, false);
    } else {
      s.dragging = false;
      const speed = status === 3 && options.momentum ? pan.velocityInView_(s.list)[0] : 0;
      const target = status === 3 ? Math.round(value - clamp(speed * .09 / delta, -1.3, 1.3)) : s.origin;
      position(s, wrap(target, s.tiles.length), options.momentum);
    }
  }

  function disconnect(s) {
    if (!s.pan) return;
    const pan = s.pan;
    s.pan = null;
    s.dragging = false;
    pan.setEnabled_(false);
    s.list.removeGestureRecognizer_(pan);
    s.swipes = [];
  }

  function connect(s) {
    if (!panAvailable || s.editing || s.tiles.length < 6) {
      disconnect(s);
      return;
    }
    const swipes = [];
    for (const item of s.tiles) {
      for (const other of item.view.gestureRecognizers() || []) {
        if (other.name() === upName && other.isEnabled()) swipes.push(other);
      }
    }
    if (s.pan && s.swipes.length === swipes.length &&
        swipes.every((g, i) => same(g, s.swipes[i]))) return;
    disconnect(s);
    // App-Infos may be activated or removed while OrbitDock is running.
    const pan = cls('UIPanGestureRecognizer').alloc().initWithTarget_action_(receiver, 'beginRefreshing');
    pan.setName_(panName);
    pan.setMaximumNumberOfTouches_(1);
    pan.setDelaysTouchesBegan_(false);
    for (const swipe of swipes) pan.requireGestureRecognizerToFail_(swipe);
    whenGone(pan, 'setEnabled:', 0);
    s.list.addGestureRecognizer_(pan);
    s.swipes = swipes;
    s.pan = pan;
  }

  function restore(list, item) {
    if (item.hidden) item.view.setHidden_(false);
    item.view.setTransform_(item.transform);
    // A tile may already have been dropped on another Home Screen page.
    const host = supports(item.view, 'superview') ? item.view.superview() : list;
    if (same(host, list)) item.view.setCenter_(item.center);
    else if (host) host.setNeedsLayout();
  }

  function release(s) {
    disconnect(s);
    for (const item of s.tiles) restore(s.list, item);
    s.tiles = [];
    s.offset = 0;
    relayout(s.list, s.capacity);
  }

  function refresh(s, force) {
    if (s.dragging) return;
    const list = s.list;
    const [left, , width, height] = list.bounds();
    if (!(width > height && height > 0)) {
      if (s.tiles.length) release(s);
      return;
    }
    const viewsNow = list.subviews().filter(v => v.isKindOfClass_('SBIconView'));
    const editing = supports(list, 'isEditing') ? list.isEditing() :
      !!(viewsNow.length && supports(viewsNow[0], 'isEditing') && viewsNow[0].isEditing());
    const changed = s.tiles.length !== viewsNow.length ||
      s.tiles.some(tile => !same(tile.view, viewsNow[tile.index]));
    const moved = width !== s.width || height !== s.height || s.editing !== editing;
    const resized = s.capacity !== s.model.maxNumberOfIcons() || s.slots !== options.slots;
    const wasCentered = s.tiles.length ? s.tiles[wrap(Math.round(s.offset), s.tiles.length)] : null;
    if (changed || moved || resized) {
      if (s.tiles.length) release(s);
      if (!editing) {
        resize(s, options.slots);
        s.slots = options.slots;
      }
      s.editing = editing;
      s.width = width;
      s.height = height;
      s.mid = left + width / 2;
      const candidates = list.subviews().filter(v => v.isKindOfClass_('SBIconView'));
      if (candidates.length > 10 || candidates.some(v => v.isHidden())) return;
      const tiles = candidates.map((view, index) => {
        const center = view.center(), side = view.bounds()[2], transform = view.transform();
        if (!(side > 0) || !Array.isArray(center) || center.length !== 2 ||
            !Array.isArray(transform) || transform.length !== 6) throw Error('Symbolgröße nicht verfügbar');
        return {view, index, center, side, transform, hidden: false, last: 0};
      }).sort((a, b) => a.center[0] - b.center[0]);
      for (const tile of tiles) {
        whenGone(tile.view, 'setHidden:', 0);
      }
      s.tiles = tiles;
      const oldIndex = wasCentered ? tiles.findIndex(t => same(t.view, wasCentered.view)) : -1;
      s.offset = Math.max(0, oldIndex);
      force = true;
    }
    if (!s.tiles.length) return;
    connect(s);
    // SpringBoard may have reapplied its own layout after opening an app.
    const sample = s.tiles[wrap(Math.round(s.offset), s.tiles.length)];
    if (!force && !s.editing && sample.position) {
      const current = sample.view.center();
      force = Math.abs(current[0] - sample.position[0]) > 1 ||
              Math.abs(current[1] - sample.position[1]) > 1;
    }
    if (force) position(s, s.offset, false);
  }

  function tick(force) {
    if (!active) return;
    try {
      if (dock && dock.dragging) {
        // A system transition can consume the final gesture callback.
        const state = dock.pan && dock.pan.state();
        if (state === 1 || state === 2) return;
        dock.dragging = false;
        dock.offset = wrap(Math.round(dock.offset), dock.tiles.length);
        force = true;
      }
      if (dock && (!dock.list.window() || !same(dock.model, dock.list.model()))) {
        const old = dock;
        dock = null;
        release(old);
      }
      if (!dock) {
        const list = views('SBIconListView').find(v => v.window() &&
          supports(v, 'iconLocation') && v.iconLocation() === 'SBIconLocationDock' && v.bounds()[2] > v.bounds()[3]);
        if (!list) { report('Kein waagerechtes iPhone-Dock gefunden'); return; }
        const model = list.model();
        if (!supports(model, 'gridSize') || !supports(model, 'maxNumberOfIcons') ||
            model.maxNumberOfIcons() !== 4) {
          report('Bitte das Standard-Dock mit vier Plätzen verwenden');
          return;
        }
        for (const old of list.gestureRecognizers() || []) {
          if (old.name() !== panName) continue;
          old.setEnabled_(false);
          list.removeGestureRecognizer_(old);
        }
        dock = {list, model, capacity: 4, tiles: [], offset: 0, swipes: []};
        if (supports(list, 'setIconsNeedLayout')) whenGone(list, 'setIconsNeedLayout', 0);
        if (supports(list, 'layoutIconsNow')) whenGone(list, 'layoutIconsNow', 0);
        else whenGone(list, 'setNeedsLayout', 0);
      }
      refresh(dock, force);
      report(dock.tiles.length + ' Apps, ' + dock.capacity + ' Plätze, ' +
             (dock.editing ? 'Bearbeiten' : dock.pan ? options.style : 'Übersicht'));
    } catch (err) {
      report('Einrichtung: ' + err);
    }
  }

  // UIKit target/action, scoped to a dedicated receiver. Actual refresh controls
  // always run their own native action. No gesture work while the dock is idle.
  try {
    receiver = cls('UIRefreshControl').alloc().init();
    panAvailable = !!receiver && hook('UIRefreshControl', 'beginRefreshing', (control, original) => {
      if (!same(receiver, control)) return original();
      if (!active || !dock) return;
      try { drag(dock); }
      catch (err) {
        dock.dragging = false;
        report('Wischgeste: ' + err);
      }
    });
    if (!panAvailable) report('Gesten nicht verfügbar. Alle Apps bleiben sichtbar.');
  } catch (err) { report('Gesten: ' + err); }

  try {
    if (!hook('SBIconListModel', 'copyWithZone:', copyDock)) report('Vorschau nicht verfügbar');
  } catch (err) { report('Vorschau: ' + err); }

  onPrefs(() => {
    options = settings();
    tick(true);
  });
  onSwitch(enabled => {
    active = !!enabled;
    if (!active && dock) {
      try {
        release(dock);
        resize(dock, 4);
        dock.slots = 0;
      } catch (err) { report('Zurücksetzen: ' + err); }
    } else tick(true);
  });
  tick(true);
  every(1.5, () => tick(false));
})();
