// Dawn 0.2.3 · local, noninteractive clock and notification header views.
// Keep the original views in their own hierarchy and let iOS lay them out.
(() => {
  'use strict';
  if (device.duo || /^iPad/.test(device.model)) return;

  // BEGIN PLAN
  // Coordinates use the window's point space, even if the native date view
  // covers the entire screen. A missing measurement is never a 0% reading.
  function zeitwerkPlan(p, env, now, battery) {
    const clamp = (x, a, b) => Math.min(Math.max(a, b), Math.max(a, x));
    const pad = x => ('0' + x).slice(-2);
    const colors = {
      Schnee: ['#FFFFFF','#EFF3F9','#8DF1D8'], Sand: ['#FFF0D5','#FFDFBB','#FFBA87'],
      Eis: ['#E1F7FF','#B1E4FF','#5BDAFF'], Flieder: ['#F6EFFF','#DDCCFF','#FFB9E6'],
      Graphit: ['#141923','#293648','#006956']
    };
    const custom = [p.ink, p.sub, p.accent].map((s, i) =>
      /^#?[a-f0-9]{6}$/i.test(s) ? '#' + s.slice(-6) : colors.Schnee[i]);
    const [ink, subtitle, accent] = colors[p.palette] || custom;
    const h = now.getHours(), hour = p.timeStyle === '24 h' ? h : (h % 12 || 12);
    const joiner = {Doppelpunkt:':', Punkt:'·', Abstand:' ', Kompakt:''}[p.separator];
    let timeText = (p.padded ? pad(hour) : String(hour)) + joiner + pad(now.getMinutes());
    if (p.seconds) timeText += joiner + pad(now.getSeconds());
    if (p.timeStyle === '12 h mit AM/PM') timeText += h < 12 ? ' AM' : ' PM';
    const weekday = ['Sonntag','Montag','Dienstag','Mittwoch','Donnerstag','Freitag','Samstag'][now.getDay()];
    const month = ['Januar','Februar','März','April','Mai','Juni','Juli','August','September','Oktober','November','Dezember'][now.getMonth()];
    const d = now.getDate(), m = now.getMonth() + 1, y = now.getFullYear();
    const caption = Array.from(String(p.caption || '').replace(/[\x00-\x1f]+/g,' ').trim()).slice(0,56).join('');
    let dateText = {
      Lang: weekday + ', ' + d + '. ' + month,
      Kurz: weekday.slice(0,2) + ' · ' + d + '. ' + month.slice(0,3),
      Numerisch: pad(d) + '.' + pad(m) + '.' + y,
      Wochentag: weekday, Monat: d + '. ' + month, ISO: y + '-' + pad(m) + '-' + pad(d),
      'Eigener Text': caption
    }[p.dateStyle];
    if (caption && p.dateStyle !== 'Eigener Text') dateText += ' · ' + caption;
    if (p.week) {
      const thursday = new Date(Date.UTC(y,m-1,d + 4 - (now.getDay() || 7)));
      const week = 1 + Math.floor((thursday.getTime() - Date.UTC(thursday.getUTCFullYear(),0,1)) / 604800000);
      dateText += (dateText ? ' · ' : '') + 'KW ' + week;
    }
    if (p.caps) dateText = dateText.toUpperCase();
    const hasDate = !!dateText && ['Über der Uhr','Unter der Uhr'].includes(p.datePosition);
    const hasPower = p.battery !== 'Aus' && battery && Number.isFinite(battery.level) && battery.level >= 0 && battery.level <= 100;
    const showBar = hasPower && p.battery !== 'Prozent';
    const showPercent = hasPower && p.battery !== 'Nur Balken';
    const charging = hasPower && battery.charging && p.charge;
    const powerInk = charging ? '#64ED96' : hasPower && p.warning && battery.level <= 20 ? '#FF6961' : accent;

    const W = env.width, margin = Math.min(p.inset, W / 4), floor = env.height - env.bottom - 12;
    const [,cy,,ch] = env.clock;
    const nativeTop = env.date ? env.date[1] : cy - 25;
    const top = Math.max(env.top + 6, p.datePosition === 'Apple' && env.date ? env.date[1] + env.date[3] : 0);
    const start = Math.max(top, Math.min(cy, nativeTop));
    const end = Math.min(floor, cy + ch + 5);
    const dateLine = hasDate ? Math.ceil(p.dateSize * 1.22) : 0;
    const powerLine = hasPower ? Math.max(showPercent ? Math.ceil(p.powerSize * 1.28) : 0, showBar ? p.barSize + 2 : 0) : 0;
    // On a very short clock shrink the auxiliary rows before encroaching
    // on widgets. Round down so the last point cannot spill over.
    const scale = p.fit ? clamp((end-start)/Math.max(1,dateLine+powerLine+38),0.38,1) : 1;
    const minClock = Math.floor(38*scale);
    const lineCount = (hasDate ? 1 : 0) + (hasPower ? 1 : 0);
    const availableGap = (end - start - Math.floor(dateLine*scale) - Math.floor(powerLine*scale) - minClock) / Math.max(1,lineCount);
    const spacing = p.fit ? clamp(availableGap,0,p.gap) : p.gap;
    const dateH = hasDate ? Math.floor(dateLine*scale) + spacing : 0;
    const powerH = hasPower ? Math.floor(powerLine*scale) + spacing : 0;
    const clockH = p.fit ? Math.max(minClock, Math.min(p.size, end - start - dateH - powerH)) : p.size;
    const stack = clockH + dateH + powerH;
    const y0 = clamp(start + Math.max(0, (end - start - stack) / 2) + p.dy, top, floor - stack);
    const dateAbove = p.datePosition === 'Über der Uhr';
    const resolve = a => a === 'Wie Uhr' ? p.align : a;
    function frame(align, shift, y, width, height) {
      const x = align === 'Mitte' ? (W - width) / 2 : align === 'Rechts' ? W - margin - width : margin;
      return [clamp(x + p.dx + shift, 10, W - width - 10), clamp(y,top,floor-height), width, height];
    }
    function row(align, shift, y, height, size, text, color) {
      const width = W - margin * 2;
      const offset = p.dx + shift;
      const left = align === 'Links' ? clamp(margin + offset, 10, W - 90) : 10;
      const right = align === 'Rechts' ? clamp(W - margin + offset, 90, W - 10) : W - 10;
      const center = clamp(W / 2 + offset, 50, W - 50);
      const w = Math.min(width, align === 'Mitte' ? 2 * Math.min(center - 10, W - 10 - center) : right - left);
      const rect = frame(align, shift, y, w, height);
      return {frame:rect,text,size,align,color};
    }
    const time = row(p.align, p.timeX, y0 + (dateAbove ? dateH : 0) + p.timeY, clockH, clockH, timeText, ink);
    const date = hasDate ? row(resolve(p.dateAlign), p.dateX, y0 + (dateAbove ? 0 : clockH + spacing) + p.dateY,
      dateH - spacing,p.dateSize*scale,dateText,subtitle) : null;
    let bar = null, power = null;
    if (hasPower) {
      const a = resolve(p.batteryAlign), height = powerH - spacing, thickness = Math.min(height,p.barSize);
      const labelW = showPercent ? Math.ceil(p.powerSize * scale * (charging ? 4.5 : 3.2)) : 0;
      const gap = showBar && showPercent ? 9 : 0;
      const width = showBar ? Math.max(36, Math.min(p.barWidth, W - 2*margin - labelW - gap)) : 0;
      const [x,y] = frame(a, p.powerX, y0 + stack - height + p.powerY, labelW + width + gap, height);
      if (showBar) bar = {frame:[x,y+(height-thickness)/2,width,thickness],color:powerInk,segments:p.battery === 'Segmente' ? 10 : 1,level:battery.level};
      if (showPercent) power = {frame:[x + width + gap,y,labelW,height],text:(charging ? '↯ ' : '') + battery.level + ' %',
        size:p.powerSize*scale,align:showBar ? 'Links' : a,color:showBar ? subtitle : powerInk};
    }
    const boxes = [time,date,bar,power].filter(Boolean).map(r => r.frame);
    const x1 = Math.max(3, Math.min(...boxes.map(b => b[0])) - 14);
    const x2 = Math.min(W - 3, Math.max(...boxes.map(b => b[0]+b[2])) + 14);
    const y1 = Math.max(p.datePosition === 'Apple' ? top : env.top,Math.min(...boxes.map(b => b[1])) - 11);
    const y2 = Math.max(...boxes.map(b => b[1]+b[3])) + 11;
    return {time,date,bar,power,back:[x1,y1,x2-x1,y2-y1],opacity:p.opacity/100};
  }
  // END PLAN

  // BEGIN NOTICES
  // Only the date presented by the visible notification header is authoritative.
  // Never derive a timestamp from rounded minutes, or request notification data.
  function createNoticeTimes() {
    'use strict';
    const Label = cls('UILabel');
    const pool = [], registeredHosts = new WeakSet();
    const same = (a,b) => a === b || !!(a && b && a.isEqual_(b));
    const rect = r => Array.isArray(r) && r.length === 4 && r.every(Number.isFinite) && r[2] > 0 && r[3] > 0;
    const matches = (a,b) => rect(a) && rect(b) && a.every((v,i) => Math.abs(v-b[i]) < 0.1);
    const kind = v => v.classForCoder().description().split('.').pop();
    const read = (v,sel) => v && v.respondsToSelector_(sel) ? v.call(sel) : null;
    const shown = v => !v.isHidden() && v.alpha() > 0.05;
    const pad = x => ('0'+x).slice(-2);
    let warned = false;

    function stamp(v, header, card, seconds, style) {
      // Mismatching dates can occur while a recycled header is being reconfigured.
      const primary = read(header,'date');
      if (!primary && header.respondsToSelector_('date')) return null;
      let ms = null;
      for (const date of [primary, read(v,'date'), read(v,'timeZoneRelativeStartDate'),
                          card && !same(header,card) ? read(card,'date') : null]) {
        if (!date) continue;
        const t = read(date,'timeIntervalSince1970');
        if (!Number.isFinite(t) || t <= 0 || t*1000 > Date.now()) return null;
        const value = Math.floor(t)*1000;
        if (ms !== null && ms !== value) return null;
        ms = value;
      }
      if (ms === null) return null;
      const d = new Date(ms);
      const time = pad(d.getHours())+':'+pad(d.getMinutes())+(seconds ? ':'+pad(d.getSeconds()) : '');
      if (style === 'Klammern' || Number(style) === 2) return '('+time+')';
      return (style === 'Strich' || Number(style) === 1 ? '– ' : '• ')+time;
    }

    function visibleInWindow(host, box) {
      const win = host.window();
      if (!win) return false;
      for (let p=host, i=0; p && i<32; p=p.superview(), i++) {
        if (!shown(p)) return false;
        const end = same(p,win);
        if (i===0 || end || p.clipsToBounds()) {
          const r = i===0 ? box : host.convertRect_toView_(box,p);
          const b = p.bounds();
          if (!rect(b) || !rect(r) || r[0]<b[0] || r[1]<b[1] ||
              r[0]+r[2]>b[0]+b[2] || r[1]+r[3]>b[1]+b[3]) return false;
        }
        if (end) return true;
      }
      return false;
    }

    function rows() {
      const list = [];
      function consider(v) {
        if (!v || !v.isKindOfClass_(Label) || !shown(v) || list.some(r=>same(v,r.v))) return;
        const host = v.superview();
        if (!host || !v.window()) return;
        let header = null, card = null;
        for (let p=host,i=0; p && i<6; p=p.superview(),i++) {
          const name = kind(p);
          if (!header && /^(NCNotificationSeamlessContentView|NCNotificationHeaderView|PLPlatterHeaderContentView)$/.test(name)) header = p;
          if (name==='NCNotificationShortLookView') { card=p; break; }
        }
        if (!header) header=card;
        if (!header || (!card && kind(header)==='PLPlatterHeaderContentView')) return;
        const owned = read(header,'dateLabel');
        if (header.respondsToSelector_('dateLabel') && !same(owned,v)) return;
        if (!owned && !/^(BSUIRelativeDateLabel|NCNotificationDateLabel)$/.test(kind(v))) return;
        if (read(header,'isDateAllDay') || read(card,'isDateAllDay')) return;
        if (!visibleInWindow(host,v.frame())) return;
        const previous = list.find(r=>same(r.host,host) || same(r.header,header));
        if (previous) { previous.ambiguous=true; return; }
        list.push({v,host,header,card});
      }
      for (const name of ['NCNotificationSeamlessContentView','BSUIRelativeDateLabel','NCNotificationDateLabel']) {
        if (!cls(name)) continue;
        for (const node of views(name) || []) {
          if (list.length>=20) break;
          try { consider(name==='NCNotificationSeamlessContentView' ? read(node,'dateLabel') : node); }
          catch (_) { /* A disappearing header is no longer a usable source. */ }
        }
      }
      return list.filter(r=>!r.ambiguous);
    }

    // Measure only rectangles. A title can own the full row while its actual
    // intrinsic width leaves a gap. Never query any sibling's text.
    function free(host,v,box) {
      const [x,y,w,h] = box;
      for (const item of host.subviews() || []) {
        if (same(item,v) || pool.some(s=>same(item,s.label)) || !shown(item)) continue;
        const f = item.frame();
        if (!rect(f)) continue;
        let [a,b,c,d] = f;
        if (b+d <= y+0.5 || b >= y+h-0.5 || a >= x+w+4 || a+c <= x-4) continue;
        if (item.isKindOfClass_(Label)) {
          const size = item.intrinsicContentSize()[0], alignment = item.textAlignment();
          if (size>0 && size<c && (alignment===0 || (alignment===4 && item.effectiveUserInterfaceLayoutDirection()===0))) {
            c = Math.ceil(size)+1;
          }
        }
        if (a+c > x-4) return false;
      }
      return true;
    }

    function make() {
      const label = Label.alloc().initWithFrame_([0,0,0,0]);
      label.setUserInteractionEnabled_(false);
      label.setIsAccessibilityElement_(false);
      label.setHidden_(true);
      whenGone(label,'setHidden:',1);
      whenGone(label,'removeFromSuperview',0);
      return {label};
    }

    function reset(slot) {
      try {
        slot.label.setHidden_(true);
        slot.label.removeFromSuperview();
        slot.label.setText_('');
      } catch (_) {}
      // Respect new native layouts, including rotation and cell reuse.
      try {
        if (slot.v && same(slot.v.superview(),slot.host) && matches(slot.v.frame(),slot.moved)) {
          slot.v.setFrame_(slot.original);
          slot.host.setNeedsLayout();
        }
      } catch (_) {}
      slot.v = slot.host = slot.original = slot.moved = null;
    }
    function clear() { for (const slot of pool) reset(slot); }

    function draw(row,slot,title) {
      const {v,host} = row, {label} = slot;
      const current = v.frame();
      const ours = same(slot.v,v) && same(slot.host,host) && matches(current,slot.moved);
      const original = ours ? slot.original : current;
      const [x,y,w,h] = original;
      const font = v.font(), color = v.textColor();
      if (!font || !color || !matches(v.convertRect_toView_(v.bounds(),host),current)) return false;
      const textWidth = v.intrinsicContentSize()[0];
      if (!(textWidth>0 && textWidth<=w+1)) return false;
      let ink=w, right=false;
      if (w-textWidth>=6) {
        const a=v.textAlignment();
        if (a!==0 && a!==2 && a!==4) return false;
        right=a===2 || (a===4 && v.effectiveUserInterfaceLayoutDirection()===1);
        ink=Math.ceil(textWidth)+1;
      }
      label.setFont_(font);
      label.setTextColor_(color);
      label.setText_(title);
      const [width,height] = label.intrinsicContentSize();
      if (!(width>0 && height>0 && height<=h+1)) return false;
      const extra = Math.ceil(width)+1, gap = 4;
      // Keep the original right edge when space is only available to the left.
      const delta = extra+gap;
      for (const shift of [0,delta]) {
        const start = x+(right ? w-ink : 0)-shift;
        const area = [start,y,ink+delta,h];
        if (!visibleInWindow(host,area) || !free(host,v,area)) continue;
        // Wide, trailing-aligned date labels can give up unused leading space.
        const shrink = right ? Math.min(w-ink,shift) : 0;
        const target = [x-shift+shrink,y,w-shrink,h];
        if (shift && !registeredHosts.has(host)) {
          whenGone(host,'setNeedsLayout',0);
          registeredHosts.add(host);
        }
        slot.v=v; slot.host=host; slot.original=original; slot.moved=shift ? target : null;
        if (!matches(current,target)) {
          const transform=read(v,'transform');
          if (transform && ![1,0,0,1,0,0].every((n,i)=>transform[i]===n)) return false;
          v.setFrame_(target);
        }
        if (!matches(v.frame(),target)) return false;
        if (!same(label.superview(),host)) host.addSubview_(label);
        label.setFrame_([start+ink+gap,y,extra,h]);
        label.setAlpha_(v.alpha());
        label.setHidden_(false);
        return true;
      }
      return false;
    }

    function refresh() {
      try {
        const enabled = pref('noticeTime');
        if (enabled!=null && !enabled) { clear(); return; }
        const seconds = !!pref('noticeSeconds'), style = pref('noticeStyle');
        const visible = rows();
        for (const slot of pool) {
          if (slot.v && !visible.some(r=>same(r.v,slot.v) && same(r.host,slot.host))) reset(slot);
        }
        for (const row of visible) {
          let slot = pool.find(s=>same(s.v,row.v));
          try {
            const title = stamp(row.v,row.header,row.card,seconds,style);
            if (!title) { if (slot) reset(slot); continue; }
            if (!slot) slot=pool.find(s=>!s.v);
            if (!slot) { slot=make(); pool.push(slot); }
            if (!draw(row,slot,title)) reset(slot);
          } catch (_) { if (slot) reset(slot); }
        }
      } catch (_) {
        clear();
        if (!warned) { warned=true; log('Mitteilungszeit: Kopfzeilen nicht verfügbar.'); }
      }
    }
    return {refresh,clear};
  }
  // END NOTICES

  const schema = {
    noticeTime: true,
    custom: true,
    design: ["Eigene Werte","Dawn"],
    align: ["Links","Mitte","Rechts"],
    inset: [30,12,72],
    dx: [0,-140,140],
    dy: [0,-120,320],
    gap: [3,0,24],
    fit: true,
    face: ["System","Rund","Mono","Avenir","DIN","Futura","Didot","Georgia","Menlo","Eigene"],
    postscript: "",
    weight: ["Fein","Leicht","Normal","Halbfett","Fett","Schwarz"],
    size: [100,48,176],
    timeStyle: ["24 h","12 h","12 h mit AM/PM"],
    separator: ["Doppelpunkt","Punkt","Abstand","Kompakt"],
    padded: true,
    seconds: false,
    timeX: [0,-140,140],
    timeY: [0,-100,100],
    datePosition: ["Über der Uhr","Unter der Uhr","Aus","Apple"],
    dateStyle: ["Lang","Kurz","Numerisch","Wochentag","Monat","ISO","Eigener Text"],
    caption: "",
    week: false,
    caps: false,
    match: false,
    dateSize: [19,12,36],
    dateAlign: ["Wie Uhr","Links","Mitte","Rechts"],
    dateX: [0,-140,140],
    dateY: [0,-100,100],
    battery: ["Balken","Segmente","Prozent","Nur Balken","Aus"],
    batteryAlign: ["Wie Uhr","Links","Mitte","Rechts"],
    barWidth: [100,44,240],
    barSize: [6,3,14],
    powerSize: [15,11,26],
    charge: true,
    warning: true,
    powerX: [0,-140,140],
    powerY: [0,-100,100],
    palette: ["Schnee","Sand","Eis","Flieder","Graphit","Eigene"],
    ink: "#FFFFFF",
    sub: "#E5E9F0",
    accent: "#78EDCA",
    panel: ["Ohne","Glas","Dunkel","Hell"],
    radius: [28,0,48],
    opacity: [100,35,100],
    shadow: true,
  };

  function settings() {
    const out = {};
    for (const key of Object.keys(schema)) {
      const spec = schema[key], value = pref(key);
      if (Array.isArray(spec)) {
        if (typeof spec[0] === 'number') {
          const n = value == null || value === '' ? NaN : Number(value);
          out[key] = Number.isFinite(n) ? Math.min(spec[2], Math.max(spec[1], n)) : spec[0];
        } else {
          const fallback = key === 'weight' ? 'Halbfett' : spec[0];
          out[key] = spec.includes(value) ? value : (value != null && spec[Number(value)]) || fallback;
        }
      } else if (typeof spec === 'boolean') {
        out[key] = value == null ? spec : !!value && value !== 'false' && value !== '0';
      } else out[key] = typeof value === 'string' ? value.trim() : spec;
    }
    // A non-destructive preset. The personal controls, including caption,
    // are still available when switching back. Notification options are separate.
    if (out.design === 'Dawn') Object.assign(out, {
      align:'Links',inset:32,dx:0,dy:0,gap:2,fit:true,face:'System',weight:'Halbfett',size:122,
      timeStyle:'24 h',separator:'Doppelpunkt',padded:true,seconds:false,timeX:0,timeY:0,
      datePosition:'Über der Uhr',dateStyle:'Lang',caption:'',week:false,caps:false,match:false,dateSize:18,
      dateAlign:'Wie Uhr',dateX:0,dateY:0,battery:'Nur Balken',batteryAlign:'Wie Uhr',
      barWidth:152,barSize:4,charge:false,warning:true,powerX:0,powerY:0,
      palette:'Eigene',ink:'#F8F7FF',sub:'#DAD7F3',accent:'#BFB1FF',panel:'Ohne',opacity:100,shadow:false
    });
    return out;
  }

  const ui = cls('UIView'), fonts = cls('UIFont'), colors = cls('UIColor');
  const notices = createNoticeTimes();
  const same = (v,u) => v === u || !!v && !!u && v.isEqual_(u);
  const rect = r => Array.isArray(r) && r.length === 4 && r.every(Number.isFinite) && r[2] > 0 && r[3] > 0;
  let p = settings(), active = true, state = null, drawing = false, revision = 0;
  let lastNotice = 0, running = false, scheduled = false, serial = 0;
  let nextBattery = 0, lastBattery = null, deviceMonitor = null, ownedMonitor = false;
  const reported = new Set(), restored = new WeakSet();

  function warnOnce(message) {
    if (!reported.has(message)) { reported.add(message); log('Dawn: ' + message); }
  }
  function call(obj, selector, ...args) {
    try { return obj && obj.respondsToSelector_(selector) ? obj.call(selector,...args) : null; }
    catch (_) { return null; }
  }
  function each(name) {
    try { return cls(name) ? views(name) || [] : []; } catch (_) { return []; }
  }
  function shared(name) { return call(cls(name),'sharedInstance'); }
  function sheetVisible() {
    const cover = shared('SBCoverSheetPresentationManager');
    const lock = shared('SBLockScreenManager');
    const awake = call(shared('SBBacklightController'),'screenIsOn');
    if (awake === false || awake === 0) return false;
    return !!(call(lock,'isUILocked') || call(lock,'isLocked') ||
      (call(cover,'isPresented') && !call(cover,'isTransitioning')));
  }

  function stopMonitor() {
    if (ownedMonitor) call(deviceMonitor,'setBatteryMonitoringEnabled:',false);
    ownedMonitor = false;
    lastBattery = null;
    nextBattery = 0;
  }
  function battery(now) {
    if (p.battery === 'Aus') { stopMonitor(); return null; }
    if (now < nextBattery && nextBattery - now <= 12000) return lastBattery;
    const controller = shared('SBUIController');
    let percent = call(controller,'batteryCapacityAsPercentage');
    let charging = call(controller,'isOnAC');
    if (!Number.isFinite(percent) || percent < 0 || percent > 100) {
      // Only enable monitoring if we cannot read the existing percentage.
      const phone = deviceMonitor || call(cls('UIDevice'),'currentDevice');
      const monitoring = call(phone,'isBatteryMonitoringEnabled');
      if (phone && (monitoring === false || monitoring === 0) && !ownedMonitor &&
          phone.respondsToSelector_('setBatteryMonitoringEnabled:')) {
        if (!deviceMonitor) whenGone(phone,'setBatteryMonitoringEnabled:',0);
        deviceMonitor = phone;
        ownedMonitor = true;
        phone.setBatteryMonitoringEnabled_(true);
      }
      const level = call(phone,'batteryLevel');
      percent = Number.isFinite(level) && level >= 0 && level <= 1 ? level * 100 : null;
      charging = [2,3].includes(call(phone,'batteryState'));
    }
    lastBattery = percent == null ? null : {level:Math.round(percent),charging:!!charging};
    nextBattery = now + (lastBattery ? 10000 : 2500);
    return lastBattery;
  }

  function visiblePath(v,win) {
    for (let i=0; v && i<32; i++, v=v.superview()) {
      if (v.isHidden() || v.alpha() < 0.05) return false;
      if (same(v,win)) return true;
    }
    return false;
  }
  function inWindow(v,win) {
    if (!v || !same(call(v,'window'),win)) return null;
    const r = v.convertRect_toView_(v.bounds(),win);
    return rect(r) ? r : null;
  }
  function isView(v) {
    return !!v && typeof v.isHidden === 'function' && typeof v.window === 'function' &&
      (typeof v.isKindOfClass_ !== 'function' || v.isKindOfClass_(ui));
  }
  function displayFor(clock) {
    const display = cls('CSProminentDisplayView');
    if (!display) return null;
    let item = clock.superview();
    for (let i=0; item && i<10; i++, item=item.superview()) {
      if (call(item,'isKindOfClass:',display)) return item;
    }
    return null;
  }
  // The date on iOS 27 is presented through a vibrancy portal. Its
  // source view may have a transparent ancestor and need not be returned
  // by a global search. Follow only the clock's own display subtree.
  function prominentDate(host,clock,win) {
    if (!host) return null;
    const typeOf = v => String(call(call(v,'classForCoder'),'description') || '').split('.').pop();
    const isDate = v => /^_?CSProminentSubtitleDateView$/.test(typeOf(v));
    const good = v => {
      if (!v || same(v,clock) || !isDate(v)) return false;
      if (v.isHidden() && !(state && same(v,state.hiddenDate))) return false;
      const f = v.convertRect_toView_(v.bounds(),win);
      return rect(f) && f[1]>=0 && f[1]<win.bounds()[3]*0.55 && f[2]>=20 && f[3]>=7 && f[3]<=86;
    };
    if (state && same(host,state.host) && state.date && state.date.isDescendantOfView_(host) && good(state.date)) return state.date;
    let left = 44;
    function scan(parent,depth) {
      if (!parent || depth>5 || left<=0) return null;
      for (const child of parent.subviews() || []) {
        if (--left<0) return null;
        if (same(child,clock) || (canvas && same(child,canvas.root))) continue;
        if (good(child)) return child;
        if (child.isHidden()) continue;
        const kind = typeOf(child);
        if (/Notification|Widget|StatusBar|Button|ImageView|PageControl|Passcode|TimeView|Label/.test(kind)) continue;
        const nested=scan(child,depth+1);
        if (nested) return nested;
      }
      return null;
    }
    return scan(host,1);
  }
  function findDate(host,clock,win,cy,ch,display) {
    // Limit this to known date elements. Never infer a date from arbitrary
    // text, hide an entire date view, or touch a widget stack.
    try {
      const row = prominentDate(display || host,clock,win);
      if (row) return row;
      if (!display && !host) {
        for (const owner of each('CSProminentDisplayView')) {
          if (!same(owner.window(),win)) continue;
          const linked = prominentDate(owner,clock,win);
          if (linked) return linked;
        }
      }
    } catch (_) { /* Older displays may only expose a subtitle getter. */ }
    const options = [];
    if (state && same(clock,state.clock) && state.date) options.push(state.date);
    for (const owner of display && !same(display,host) ? [display,host] : [host]) {
      for (const sel of ['subtitleView','dateSubtitleView','_dateSubtitleView','dateLabel','_dateLabel']) {
        const v = call(owner,sel);
        if (v) options.push(v);
      }
    }
    function check(v) {
      if (!isView(v) || same(v,clock) || same(v,host) || same(v,display) || (v.isHidden() && !(state && same(state.hiddenDate,v)))) return false;
      const r = inWindow(v,win);
      if (!r || r[2]<16 || r[3]<7 || r[3]>86 || r[1]<cy-98 || r[1]>cy+ch+42) return false;
      if (clock.isDescendantOfView_(v) || v.isDescendantOfView_(clock)) return false;
      return visiblePath(v.superview(),win);
    }
    function usable(v) { try { return check(v); } catch (_) { return false; } }
    const known = options.find(usable);
    if (known) return known;
    // The prominent display can draw the date in a separate vibrancy
    // branch without providing a subtitleView getter (iOS 27). Match
    // only its actual date element and never conceal the entire branch.
    for (const kind of ['CSProminentSubtitleDateView','SBFLockScreenDateSubtitleView','_SBFLockScreenDateStringView','CSProminentSubtitleView']) {
      const match = each(kind).find(v => usable(v) && (!host || v.isDescendantOfView_(host) || (display && v.isDescendantOfView_(display))));
      if (match) return match;
    }
    return null;
  }
  function inspect(clock,host) {
    if (!isView(clock) || (clock.isHidden() && !(state && same(clock,state.clock)))) return null;
    const win = clock.window(), parent = clock.superview();
    if (!win || !parent || !visiblePath(parent,win) || clock.alpha() < 0.05) return null;
    const [, ,width,height] = win.bounds(), r = inWindow(clock,win);
    if (!r || width<280 || width>640 || height<=width || r[2]<55 || r[3]<35 ||
        r[1]<0 || r[1]>height*0.55 || r[3]>height*0.58 || r[0]+r[2]/2<0 || r[0]+r[2]/2>width) return null;
    if (host && !clock.isDescendantOfView_(host)) return null;
    const display = displayFor(clock);
    if (call(display,'usesEditingLayout') || call(host,'usesEditingLayout')) return null;
    host = host || display;
    const date = findDate(host,clock,win,r[1],r[3],display);
    const d = inWindow(date,win);
    const safe = call(win,'safeAreaInsets') || [0,0,0,0];
    const env = {width,height,clock:r,date:d,top:Math.max(safe[0]||0,20),bottom:safe[2]||0};
    return {clock,host,parent,win,date,env};
  }
  function locate() {
    function candidate(clock,host) {
      try { return inspect(clock,host); } catch (_) { return null; }
    }
    if (state) {
      const current = candidate(state.clock,state.host);
      if (current) return current;
    }
    const dates = [...each('CSProminentDisplayView'),...each('SBFLockScreenDateView')];
    for (const host of dates) {
      for (const sel of ['timeView','_timeLabel','timeLabel']) {
        const c = candidate(call(host,sel),host);
        if (c) return c;
      }
    }
    for (const clock of each('CSProminentTimeView')) {
      const c = candidate(clock,dates.find(d => clock.isDescendantOfView_(d)) || null);
      if (c) return c;
    }
    return null;
  }

  function ink(hex,alpha) {
    const n = parseInt(hex.slice(1),16);
    return colors.colorWithRed_green_blue_alpha_((n>>16)/255,((n>>8)&255)/255,(n&255)/255,alpha);
  }
  function type(size, useFace, digits) {
    const weight = useFace ? {Fein:-0.6,Leicht:-0.4,Normal:0,Halbfett:0.3,Fett:0.4,Schwarz:0.62}[p.weight] : 0.23;
    if (useFace && p.face === 'Mono') {
      const mono = call(fonts,'monospacedSystemFontOfSize:weight:',size,weight);
      if (mono) return mono;
    }
    const names = {Rund:'ArialRoundedMTBold', Avenir:'AvenirNext-DemiBold', DIN:'DINAlternate-Bold',
      Futura:'Futura-Medium', Didot:'Didot', Georgia:'Georgia', Menlo:'Menlo-Bold', Eigene:p.postscript};
    if (useFace && names[p.face] && names[p.face].length<=96) {
      const face = call(fonts,'fontWithName:size:',names[p.face],size);
      if (face) return face;
      warnOnce('Schrift nicht verfügbar. Verwende Systemschrift.');
    }
    return digits ? fonts.monospacedDigitSystemFontOfSize_weight_(size,weight) : fonts.systemFontOfSize_weight_(size,weight);
  }
  function make(kind,parent) {
    const v = cls(kind).alloc().initWithFrame_([0,0,1,1]);
    v.setUserInteractionEnabled_(false);
    if (parent) parent.addSubview_(v);
    return v;
  }
  function corner(v,r) {
    v.layer().setCornerRadius_(r);
    v.setClipsToBounds_(true);
  }
  let canvas = null;
  function buildCanvas() {
    const root = make('UIView',null);
    root.setHidden_(true);
    whenGone(root,'setHidden:',1);
    whenGone(root,'removeFromSuperview',0);
    const background = make('UIView',root);
    const content = make('UIView',root);
    const label = () => {
      const v = make('UILabel',content);
      v.setAdjustsFontSizeToFitWidth_(true);
      v.setMinimumScaleFactor_(0.25);
      v.setNumberOfLines_(1);
      return v;
    };
    return {root,background,content,time:label(),date:label(),power:label(),tracks:[],glass:null};
  }
  function panel(box) {
    const {background} = canvas;
    if (canvas.glass) canvas.glass.setHidden_(true);
    background.setHidden_(p.panel === 'Ohne');
    if (p.panel === 'Ohne') return;
    background.setFrame_(box);
    corner(background,Math.min(p.radius,box[3]/2));
    if (p.panel === 'Glas') {
      if (!canvas.glass) {
        const effect = call(cls('UIGlassEffect'),'effectWithStyle:',0);
        if (effect) {
          const glass = make('UIVisualEffectView',background);
          try {
            glass.setEffect_(effect);
            canvas.glass = glass;
          } catch (_) { glass.removeFromSuperview(); }
        }
      }
      if (canvas.glass) {
        background.setBackgroundColor_(colors.clearColor());
        canvas.glass.setFrame_([0,0,box[2],box[3]]);
        canvas.glass.setHidden_(false);
        return;
      }
    }
    background.setBackgroundColor_(p.panel === 'Hell' ? ink('#FFFFFF',0.68) : ink('#0C111C',0.5));
  }
  function paintLabel(v,row,isTime) {
    v.setHidden_(!row);
    if (!row) return;
    const size = row.size;
    v.setFont_(type(size,isTime || (same(v,canvas.date) && p.match),!same(v,canvas.date)));
    v.setTextColor_(ink(row.color,1));
    v.setTextAlignment_({Links:0,Mitte:1,Rechts:2}[row.align]);
    v.setShadowColor_(p.shadow ? ink('#000000',0.35) : colors.clearColor());
    v.setShadowOffset_([0,isTime ? 2 : 1]);
    v.setText_(row.text);
    // UILabel's intrinsic line box extends above and below the visible
    // digits. Give it room while keeping the optical center at the anchor.
    const [x,y,w,h] = row.frame;
    const line = Math.max(h, Math.ceil(call(v.font(),'lineHeight') || size*1.25));
    v.setFrame_([x,y-(line-h)/2,w,line]);
  }
  function drawMeter(bar) {
    const {tracks,content} = canvas;
    const n = bar ? bar.segments : 0;
    for (let i=n; i<tracks.length; i++) tracks[i].track.setHidden_(true);
    if (!bar) return;
    const [x,y,w,h] = bar.frame;
    const gap = n===1 ? 0 : Math.min(3,w/22);
    const part = (w-(n-1)*gap)/n;
    for (let i=0;i<n;i++) {
      if (!tracks[i]) {
        const track = make('UIView',content);
        tracks.push({track,fill:make('UIView',track)});
      }
      const {track,fill} = tracks[i];
      const width = Math.max(0,Math.min(1,bar.level*n/100-i))*part;
      track.setFrame_([x+i*(part+gap),y,part,h]);
      track.setBackgroundColor_(ink(bar.color,0.27));
      corner(track,Math.min(part/2,h/2));
      fill.setBackgroundColor_(ink(bar.color,1));
      fill.setFrame_([0,0,width,h]);
      corner(fill,Math.min(width/2,h/2));
      track.setHidden_(false);
    }
  }

  function hide(v) {
    if (!v || v.isHidden()) return;
    if (!restored.has(v)) { whenGone(v,'setHidden:',0); restored.add(v); }
    v.setHidden_(true);
  }
  function releaseClock() {
    if (canvas) {
      call(canvas.root,'setHidden:',true);
      call(canvas.root,'removeFromSuperview');
    }
    if (!state) return;
    call(state.clock,'setHidden:',false);
    call(state.hiddenDate,'setHidden:',false);
    state = null;
  }
  function fitsAncestors(anchor,win,frames) {
    for (let v=anchor,i=0; v && i<32; v=v.superview(),i++) {
      if (same(v,win)) return true;
      if (!call(v,'clipsToBounds')) continue;
      const b = inWindow(v,win);
      if (!b || frames.some(r => r[0]<b[0]-1 || r[1]<b[1]-1 ||
          r[0]+r[2]>b[0]+b[2]+1 || r[1]+r[3]>b[1]+b[3]+1)) return false;
    }
    return false;
  }
  function paint(c,now) {
    const {clock,host,parent,win,date,env} = c;
    if (state && (!same(state.clock,clock) || !same(state.parent,parent) || !same(state.date,date))) releaseClock();
    if (!canvas) canvas = buildCanvas();
    const {root,content} = canvas;
    // The clock may be a small subview of the full-screen date view.
    // Mount in the date view where possible so x/y edits are not cropped.
    const anchor = host || parent;
    const box = win.convertRect_toView_([0,0,env.width,env.height],anchor);
    if (!rect(box) || Math.abs(box[2]-env.width)>2 || Math.abs(box[3]-env.height)>2) {
      releaseClock(); return;
    }
    const metrics = battery(now.getTime());
    const key = JSON.stringify([revision,box,env,metrics]);
    if (!state) state = {clock,host,date,parent,hiddenDate:null,key:null,minute:null};
    const redraw = state.key !== key || !same(root.superview(),anchor);
    const minute = Math.floor(now.getTime()/60000);
    if (redraw || state.minute !== minute || p.seconds) {
      // If the date is drawn by an unknown host, preserve it. Reserve the
      // space above the clock so the two dates cannot sit on top of each other.
      const options = date ? p : {...p,datePosition:'Apple'};
      const dimensions = date ? {...env} : {...env,top:Math.max(env.top,env.clock[1]-6)};
      // A tall stretched Apple clock is common on photo wallpapers. Place
      // Dawn close to the original date instead of halfway down the image.
      if (p.design === 'Dawn') {
        dimensions.clock = env.clock.slice();
        dimensions.clock[3] = Math.min(env.clock[3],160);
      }
      const plan = zeitwerkPlan(options,dimensions,now,metrics);
      if (redraw) {
        state.frames = [plan.time,plan.date,plan.bar,plan.power].filter(Boolean).map(row=>row.frame);
        root.setFrame_(box);
        content.setFrame_([0,0,box[2],box[3]]);
        content.setAlpha_(plan.opacity);
        panel(plan.back);
        paintLabel(canvas.time,plan.time,true);
        paintLabel(canvas.date,plan.date,false);
        paintLabel(canvas.power,plan.power,false);
        drawMeter(plan.bar);
        if (!same(root.superview(),anchor)) anchor.addSubview_(root);
        if (!same(root.superview(),anchor) || !same(root.window(),win)) throw Error('clock detached');
        state.key = key;
        if (!date) warnOnce('Die Datumszeile wird von iOS verwaltet.');
        else if (p.datePosition !== 'Apple') warnOnce('Eigene Datumszeile aktiv.');
      } else {
        canvas.time.setText_(plan.time.text);
        if (state.minute !== minute && plan.date) canvas.date.setText_(plan.date.text);
      }
      state.minute = minute;
    }
    // Never hide the original before a complete replacement is in its window.
    if (!fitsAncestors(anchor,win,state.frames)) {
      releaseClock();
      warnOnce('Die eingestellte Position liegt außerhalb der iOS-Uhrfläche.');
      return;
    }
    root.setHidden_(false);
    hide(clock);
    if (date && p.datePosition !== 'Apple') {
      state.hiddenDate = date;
      hide(date);
    } else if (state.hiddenDate) {
      state.hiddenDate.setHidden_(false);
      state.hiddenDate = null;
    }
  }

  function suspend() {
    if (!running && !state && !ownedMonitor) return;
    running = false;
    releaseClock();
    stopMonitor();
    notices.clear();
    lastNotice = 0;
  }
  function refresh() {
    if (!active || drawing) return;
    drawing = true;
    try {
      if (!sheetVisible()) { suspend(); return; }
      running = true;
      const now = new Date();
      if (p.custom) {
        try {
          const candidate = locate();
          if (candidate) paint(candidate,now);
          else { if (state) releaseClock(); stopMonitor(); }
        } catch (_) {
          releaseClock();
          stopMonitor();
          warnOnce('Dieses Uhr-Layout wird nicht unterstützt. Die iOS-Uhr bleibt sichtbar.');
        }
      } else {
        if (state) releaseClock();
        stopMonitor();
      }
      if (p.noticeTime && (now.getTime()-lastNotice >= 1400 || now.getTime()<lastNotice)) {
        notices.refresh();
        lastNotice = now.getTime();
      }
    } catch (_) { suspend(); }
    finally { drawing = false; }
  }
  function tick() {
    const current = ++serial;
    if (!active || !(p.custom || p.noticeTime)) return;
    refresh();
    // Always use wall time. Do not run a seconds ticker on the Home Screen.
    const ms = running && state ? Math.min(p.seconds ? 1010-Date.now()%1000 : 60010-Date.now()%60000,1500)
      : p.custom ? 650 : 1500;
    after(Math.max(0.05,ms/1000),() => { if (active && current === serial) tick(); });
  }
  function changed() {
    if (!active || scheduled || drawing) return;
    scheduled = true;
    after(0,() => { scheduled = false; if (active) tick(); });
  }
  onSwitch(on => {
    active = !!on;
    if (!active) { ++serial; suspend(); return; }
    p = settings();
    revision++;
    tick();
  });
  onPrefs(() => {
    p = settings();
    revision++;
    lastNotice = 0;
    if (!p.noticeTime) notices.clear();
    if (!p.custom) { releaseClock(); stopMonitor(); }
    if (!p.custom && !p.noticeTime) suspend();
    tick();
  });
  // Only watch attachment of the date view, never per-frame UIKit layout.
  const viewType = cls('CSProminentDisplayView') ? 'CSProminentDisplayView' : 'SBFLockScreenDateView';
  if (cls(viewType)) {
    try { hook(viewType,'didMoveToWindow',(_,orig) => { orig(); changed(); }); } catch (_) {}
  }
  tick();
})();
