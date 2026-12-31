// Zwischenzeit — display-only UI for Apple's Clock. No timer commands, stored
// timer data or touch handlers. The native tap still opens the timer detail.
(() => {
  'use strict';
  const app = cls('UIApplication').sharedApplication();
  const tableCell = cls('UITableViewCell'), collectionCell = cls('UICollectionViewCell');
  const badgeTag = 17342701;
  const pool = [];
  let live = [], stop = null, warned = false, active = false;
  const equal = (a,b) => a === b || !!(a && b && a.isEqual_(b));
  const pad = n => ('0' + n).slice(-2);
  const number = s => s.replace(/[٠-٩۰-۹]/g, c => String(c.charCodeAt(0) & 15));
  function remaining(text) {
    if (typeof text !== 'string') return null;
    // Ignore fractional stopwatch readings, picker values, labels and dates.
    const s = number(text.replace(/[\u200e\u200f\u2066-\u2069]/g, '').trim());
    const m = /^(?:(\d{1,2}):)?(\d{1,2}):([0-5]\d)$/.exec(s);
    if (!m || (m[1] && +m[2] >= 60)) return null;
    return +(m[1] || 0)*3600 + +m[2]*60 + +m[3];
  }
  function duration(text) {
    if (typeof text !== 'string') return null;
    const raw = number(text.toLowerCase().trim()).replace(/^(?:noch|remaining)\s+|\s+(?:übrig|verbleibend|left|remaining)$/g, '');
    const exact = remaining(raw);
    if (exact !== null) return exact;
    // VoiceOver can expose a spoken duration rather than colon-separated digits.
    // Parse the entire value; never pick a stray number out of a user label.
    const units = raw.replace(/,?\s+(?:und |and )?(?=\d)/g,' ');
    const m = /^(?:(\d{1,2})\s*(?:stunden?|hours?|std\.?) )?(?:(\d{1,2})\s*(?:minuten?|minutes?|min\.?) )?(\d{1,2})\s*(?:sekunden?|seconds?|sek\.?|sec\.?)$/.exec(units);
    if (!m || +m[2]>=60 || +m[3]>=60) return null;
    return +(m[1] || 0)*3600 + +(m[2] || 0)*60 + +m[3];
  }
  function clock(until, now, seconds) {
    const end = new Date(until), today = new Date(now);
    const day = d => Date.UTC(d.getFullYear(), d.getMonth(), d.getDate());
    const plus = (day(end) - day(today))/86400000;
    return 'Ende ' + pad(end.getHours()) + ':' + pad(end.getMinutes()) +
      (seconds ? ':' + pad(end.getSeconds()) : '') + (plus > 0 ? ' +' + plus : '');
  }

  // Limit work to actual Clock content visible on screen, excluding hidden
  // parent containers, offscreen list cells and any labels created here.
  function visible(v) {
    const win = v.window();
    if (!win || !win.isKeyWindow()) return null;
    const rect = v.convertRect_toView_(v.bounds(), win);
    const [x,y,w,h] = rect, [, ,W,H] = win.bounds();
    if (!(w>0 && h>0 && x+w/2>0 && x+w/2<W && y+h/2>0 && y+h/2<H)) return null;
    let host = win;
    for (let p=v, i=0; p && i<18; p=p.superview(), i++) {
      if (p.isHidden() || p.alpha() < 0.1) return null;
      if (host === win && (p.isKindOfClass_(tableCell) || p.isKindOfClass_(collectionCell))) host = p;
    }
    return { v, win, host, x, y, w, h };
  }
  function candidates() {
    const list = [], stopped = [];
    for (const v of views('UILabel')) {
      const t = remaining(v.text());
      if (!t || v.tag() === badgeTag) continue;
      const item = visible(v);
      if (item) list.push({ ...item, t });
    }
    for (const b of views('UIButton')) {
      const title = b.currentTitle(), action = b.accessibilityLabel() || title || '';
      if (/\b(?:resume|fortsetzen|weiter|starten|start)\b/i.test(action)) {
        const item = visible(b);
        if (item) stopped.push(item);
        continue;
      }
      const t = remaining(title) || duration(b.accessibilityValue()) || duration(action);
      if (!t) continue;
      const item = visible(b);
      if (item && !list.some(row => equal(row.host,item.host) &&
          row.x+row.w/2>=item.x && row.x+row.w/2<=item.x+item.w &&
          row.y+row.h/2>=item.y && row.y+row.h/2<=item.y+item.h)) list.push({ ...item, t });
    }
    // Some list rows expose the time only as an accessibility value or label.
    for (const kind of ['UITableViewCell', 'UICollectionViewCell']) {
      for (const v of views(kind)) {
        const t = duration(v.accessibilityValue()) || duration(v.accessibilityLabel());
        if (!t || list.some(row => equal(row.host,v))) continue;
        const item = visible(v);
        if (item) list.push({ ...item, t, cellOnly:true });
      }
    }
    return { list, stopped };
  }
  function otherTab() {
    // Unknown or absent tab labels are normal in detail views. Fall back to
    // the observed countdown instead of assuming a particular tab position.
    for (const bar of views('UITabBar')) {
      if (bar.isHidden() || !bar.window()) continue;
      const selected = bar.selectedItem();
      if (selected && /^(?:weltuhr|world clock|wecker|alarms?|stoppuhr|stopwatch)$/i.test(selected.title())) return true;
    }
    return false;
  }
  // Estimate the finish from *changes*, never from a single clock-like
  // string. Preserve the estimate across subsequent ticks to avoid jitter.
  function measure(row, old, now) {
    const state = { ...row, tick: now, last: now, end: 0 };
    if (!old || now < old.last || now-old.last > 1600) return state;
    const elapsed = now-old.tick;
    const delta = old.t-row.t;
    if (delta === 0) {
      if (elapsed < 1500) {
        state.tick = old.tick;
        if (old.end > now) state.end = old.end;
      }
    } else if (delta>0 && Math.abs(delta*1000 - elapsed) <= 1100) {
      const observed = now + row.t * 1000;
      state.end = old.end && Math.abs(old.end-observed)<900 ? old.end : observed;
    } else if (delta < 0 && old.end > now && elapsed < 1500) {
      // The visible running timer was extended. Recompute on this same poll.
      state.end = now + row.t*1000;
    }
    return state;
  }

  function createBadge() {
    const label = cls('UILabel').alloc().initWithFrame_([0,0,0,0]);
    label.setTag_(badgeTag);
    label.setUserInteractionEnabled_(false);
    label.setTextAlignment_(1);
    label.setFont_(cls('UIFont').monospacedDigitSystemFontOfSize_weight_(13,0.35));
    label.setAdjustsFontSizeToFitWidth_(true);
    label.setMinimumScaleFactor_(0.77);
    label.setTextColor_(cls('UIColor').systemOrangeColor());
    label.setBackgroundColor_(cls('UIColor').secondarySystemBackgroundColor());
    label.layer().setCornerRadius_(10);
    label.setClipsToBounds_(true);
    whenGone(label,'setHidden:',1);
    return label;
  }
  function draw(row, label, title) {
    const { host, win, v, cellOnly } = row;
    const [x,y,width,h] = v.convertRect_toView_(v.bounds(), host);
    const [, ,W,H] = host.bounds();
    const isCell = !equal(host,win);
    const w = Math.min(title.length>10 ? 121 : 91, W-16);
    const right = W - (isCell ? 74 : 10);
    let frame;
    // Leave room for the native pause/resume button on the right of a row.
    const after = x + width + 6;
    if (isCell) {
      if (!cellOnly && after+w <= right) frame = [after,y+(h-23)/2,w,23];
      else {
        const available = right - (cellOnly ? 136 : x + Math.min(width, v.intrinsicContentSize()[0]) + 4);
        const fit = Math.min(w, available);
        if (fit < (title.length>10 ? 94 : 72)) return false;
        frame = [right-fit,(H-23)/2,fit,23];
      }
    } else {
      const left = Math.min(W-w-8, Math.max(8, x + (width-w)/2));
      const top = y>60 ? y-30 : y+h+7;
      if (top+23>H-8) return false;
      frame = [left,top,w,23];
    }
    label.setText_(title);
    label.setFrame_(frame);
    if (!equal(label.superview(),host)) {
      label.removeFromSuperview();
      host.addSubview_(label);
    }
    label.setHidden_(false);
    return true;
  }
  function hideFrom(i) {
    for (; i<pool.length; i++) {
      if (pool[i].superview()) pool[i].removeFromSuperview();
    }
  }
  function clear() { live = []; hideFrom(0); }
  function refresh() {
    try {
      if (!active || app.applicationState() !== 0 || otherTab()) { clear(); return; }
      const { list: rows, stopped } = candidates();
      const now = Date.now(), next = [];
      let count = 0;
      for (const row of rows) {
        if (stopped.some(b => equal(b.host,row.host) && (!equal(row.host,row.win) || rows.length===1))) continue;
        const old = live.find(p => equal(p.v,row.v) && equal(p.host,row.host));
        const state = measure(row,old,now);
        next.push(state);
        if (!state.end) continue;
        if (!pool[count]) pool.push(createBadge());
        if (draw(row,pool[count],clock(state.end,now,!!pref('seconds')))) count++;
      }
      hideFrom(count);
      live = next;
    } catch (e) {
      clear();
      if (!warned) { warned=true; log('Zwischenzeit: Timer-Anzeige nicht lesbar.', String(e)); }
    }
  }
  function toggle(on) {
    active = !!on;
    if (stop) { stop(); stop = null; }
    clear();
    if (on) { refresh(); stop = every(0.5,refresh); }
  }
  onSwitch(toggle);
  onPrefs(() => { if (stop) refresh(); });
  toggle(true);
})();
