// Passt noch rein? Only observe the visible queue. Never request media,
// playback commands, a Spotify account or non-UI track metadata.
(() => {
  'use strict';
  const app = cls('UIApplication').sharedApplication();
  const color = cls('UIColor'), font = cls('UIFont');
  const same = (a,b) => a === b || !!(a && b && a.isEqual_(b));
  const pad = x => ('0'+x).slice(-2);
  const hhmm = d => pad(d.getHours()) + ':' + pad(d.getMinutes());
  const mmss = s => Math.floor(s/60) + ':' + pad(s%60);
  const gap = 7;
  const action = 'updateCurrentPageDisplay', actions = new Map();
  let active = true, ui, deadline = null, estimate = false, sample = null;
  let notice = false, stop;
  const queueTitle = /^(?:warteschlange(?: wiedergeben)?|play queue|queue)$/i;
  const upcoming = /^(?:als nächstes|nächste (?:songs|titel)|weiter mit|next (?:in queue|up|from)|up next)(?:[\s:·]|$)/i;
  const nowTitle = /^(?:aktueller titel|läuft (?:jetzt|gerade)|now playing|currently playing)$/i;
  const timePattern = /^(?:(\d{1,2}):)?(\d{1,3}):([0-5]\d)$/;
  function sec(text) {
    const m = timePattern.exec(String(text || '').trim());
    if (!m || (m[1] && +m[2] >= 60)) return null;
    return +(m[1] || 0)*3600 + +m[2]*60 + +m[3];
  }
  function left(text) {
    if (typeof text !== 'string') return null;
    const s = text.trim();
    if (/^[-−–]/.test(s)) return sec(s.slice(1));
    const pair = s.split(/\s*(?:\/|\bof\b|\bvon\b)\s*/i);
    if (pair.length !== 2) return null;
    const from = sec(pair[0]), to = sec(pair[1]);
    return from != null && to != null && to>=from ? to-from : null;
  }
  function rowDuration(row) {
    for (const t of row.texts) {
      const n = sec(t);
      if (n) return n;
    }
    const a = row.view.accessibilityValue() || row.view.accessibilityLabel() || '';
    const match = /(?:^|[,·]\s*)((?:\d{1,2}:)?\d{1,3}:[0-5]\d)\s*$/.exec(a);
    return match && sec(match[1]);
  }
  function position(v) {
    const win = v.window();
    if (!win || !win.isKeyWindow()) return null;
    const [x,y,w,h] = v.convertRect_toView_(v.bounds(),win);
    const [, ,W,H] = win.bounds();
    if (!(w>0 && h>0 && x+w/2>0 && x+w/2<W && y+h/2>0 && y+h/2<H)) return null;
    for (let p=v, i=0; p && i<18; p=p.superview(),i++)
      if (p.isHidden() || p.alpha() < 0.1) return null;
    return {view:v,win,x,y,w,h,W,H,mid:y+h/2};
  }
  function readQueue() {
    // A heading must be visible. Never infer the start of a scrolled queue
    // merely from the first row that happens to be on screen.
    const labels = [], headings = [];
    for (const v of views('UILabel')) {
      const t = (v.text() || '').trim();
      if (!t) continue;
      labels.push({v,t});
      if (!(queueTitle.test(t) || upcoming.test(t) || nowTitle.test(t))) continue;
      const pos = position(v);
      if (pos) headings.push({...pos,t});
    }
    const title = headings.find(h => queueTitle.test(h.t));
    const now = headings.find(h => nowTitle.test(h.t));
    const next = headings.filter(h => upcoming.test(h.t)).sort((a,b) => a.y-b.y)[0];
    const head = title || (now && next ? now : null);
    if (!head || head.W<240 || head.H<285) return null;
    const { win,W,H } = head;
    const rows = [];
    for (const kind of ['UITableViewCell','UICollectionViewCell']) {
      for (const v of views(kind)) {
        const p = position(v);
        if (!p || !same(win,p.win) || p.w<W*0.68 || p.h<36 || p.h>145 ||
            headings.some(h => h.mid >= p.y && h.mid < p.y+p.h) ||
            rows.some(row => Math.abs(row.mid-p.mid)<gap)) continue;
        rows.push({...p,texts:[]});
      }
    }
    rows.sort((a,b)=>a.y-b.y);
    const after = next ? rows.filter(r=>r.mid>next.mid) : [];
    const current = next && rows.filter(r=>r.mid>head.mid && r.mid<next.mid).pop();
    let remaining = null;
    const badgeLabel=ui && ui.badge.titleLabel();
    for (const {v,t} of labels) {
      // Avoid walking the entire hierarchy for every artist/title label.
      if (sec(t)===null && left(t)===null && (!current || current.texts.some(s=>sec(s)==null && left(s)==null))) continue;
      if (ui && (same(v,badgeLabel) || v.isDescendantOfView_(ui.sheet))) continue;
      if (sec(t)===null && left(t)===null) {
        const [,y,,h]=v.convertRect_toView_(v.bounds(),win);
        if (y+h/2<current.y || y+h/2>=current.y+current.h) continue;
      }
      const p = position(v);
      if (!p || !same(win,p.win)) continue;
      const row = rows.find(r=>p.mid>=r.y && p.mid<=r.y+r.h);
      if (row) row.texts.push(t);
      if ((!row || row===current) && left(t)!=null) remaining = left(t);
    }
    if (remaining==null && current) remaining = left(current.view.accessibilityValue());
    if (remaining==null) {
      for (const slider of views('UISlider')) {
        const p = position(slider);
        if (p && same(win,p.win) && left(slider.accessibilityValue())!=null) {
          remaining = left(slider.accessibilityValue());
          break;
        }
      }
    }
    let playing = null;
    for (const b of views('UIButton')) {
      const label = (b.accessibilityLabel() || b.currentTitle() || '').trim();
      if (!/^(?:pause|pausieren|wiedergabe pausieren|play|abspielen|wiedergabe|fortsetzen)$/i.test(label)) continue;
      const p = position(b);
      if (!p || !same(win,p.win) || after.some(r=>p.mid>=r.y && p.mid<r.y+r.h)) continue;
      playing = /paus/i.test(label);
      break;
    }
    return {win,W,H,head,next,after,current,remaining,playing};
  }
  function forecast(q,now) {
    if (!deadline) return {text:'Abfahrt wählen'};
    if (now >= deadline) return {text:'Zeit erreicht'};
    if (!q.next || !q.after.length) return {text:'Zum Anfang scrollen'};
    let time = q.remaining, guessed = false;
    if (time==null) {
      if (!estimate) return {text:'Restzeit fehlt · ändern'};
      // Use only an explicitly accepted estimate. Decrease it while playback
      // is visibly running. Never continue the clock during a detected pause.
      const current = q.current;
      const name = current && current.texts.find(t=>!sec(t) && left(t)==null);
      if (!sample || (sample.name && name && sample.name!==name))
        sample = {name, left:sec(pref('rest')) || 120, time:now, running:false};
      const dt = now - sample.time;
      if (sample.running && q.playing===true && dt>0 && dt<2200) sample.left = Math.max(0,sample.left-dt/1000);
      sample.time = now;
      sample.running = q.playing===true;
      time = sample.left; guessed=true;
    } else sample = null;
    const budget = (deadline-now)/1000;
    let count = 0, border = q.after[0].y-2;
    if (budget>=time) {
      for (const row of q.after) {
        let duration = rowDuration(row);
        if (!duration) {
          if (!estimate) return {text:'Titellänge fehlt · ändern'};
          guessed=true; duration=sec(pref('track')) || 210;
        }
        if (time+duration>budget) break;
        count++; time+=duration; border=row.y+row.h-2;
      }
    }
    const all = count===q.after.length;
    return {
      text:(guessed?'≈ ':'') + hhmm(deadline) + ' · ' + (all?'≥ ':'') + count + ' Titel',
      border
    };
  }
  function view(kind,parent) {
    const obj = cls(kind).alloc().initWithFrame_([0,0,1,1]);
    if (parent) parent.addSubview_(obj);
    return obj;
  }
  function curve(v,r) { v.layer().setCornerRadius_(r); v.setClipsToBounds_(true); }
  function button(parent,title,fn) {
    const b = view('UIButton',parent);
    const dest = view('UIPageControl',null), tag = 17347400+actions.size;
    dest.setTag_(tag);
    actions.set(tag,{dest,fn});
    b.addTarget_action_forControlEvents_(dest,action,64);
    b.setTitle_forState_(title,0);
    b.setTitleColor_forState_(color.whiteColor(),0);
    b.titleLabel().setFont_(font.systemFontOfSize_weight_(14,0.42));
    b.titleLabel().setAdjustsFontSizeToFitWidth_(true);
    b.setBackgroundColor_(color.darkGrayColor());
    curve(b,14);
    return b;
  }
  function setup() {
    const line=view('UIView',null), sheet=view('UIView',null);
    const badge=button(null,'Abfahrt wählen',open);
    line.setUserInteractionEnabled_(false);
    line.setBackgroundColor_(color.systemGreenColor());
    badge.setBackgroundColor_(color.blackColor().colorWithAlphaComponent_(0.88));
    badge.setTitleColor_forState_(color.systemGreenColor(),0);
    sheet.setBackgroundColor_(color.secondarySystemBackgroundColor());
    curve(sheet,20);
    const picker=view('UIDatePicker',sheet);
    picker.setDatePickerMode_(0); // Time
    picker.setPreferredDatePickerStyle_(1); // Wheels
    const explain=view('UILabel',sheet);
    explain.setTextAlignment_(1);
    explain.setFont_(font.systemFontOfSize_weight_(13,0.24));
    explain.setAdjustsFontSizeToFitWidth_(true);
    explain.setTextColor_(color.labelColor());
    const change=button(sheet,'',()=>{ ui.draft=!ui.draft; explainEstimates(); });
    const cancel=button(sheet,'Abbrechen',()=>sheet.removeFromSuperview());
    const apply=button(sheet,'Übernehmen',()=>{
      const selected=new Date(picker.date().timeIntervalSince1970()*1000);
      const now=new Date(), target=new Date(now.getTime());
      target.setHours(selected.getHours(),selected.getMinutes(),0,0);
      if (target<=now) target.setDate(target.getDate()+1);
      deadline=target; estimate=ui.draft; sample=null;
      sheet.removeFromSuperview(); update();
    });
    for (const v of [sheet,badge,line]) whenGone(v,'setHidden:',1);
    return {sheet,badge,line,picker,explain,change,cancel,apply};
  }
  function explainEstimates() {
    ui.change.setTitle_forState_('Fehlende Zeiten schätzen · '+(ui.draft?'Ein':'Aus'),0);
    ui.explain.setText_('Rest '+mmss(sec(pref('rest'))||120)+' · Pro Titel '+mmss(sec(pref('track'))||210));
  }
  function open() {
    const win=ui.badge.window();
    if (!win) return;
    const [, ,W,H]=win.bounds(), w=Math.min(W-16,360), h=Math.min(H-16,364);
    ui.draft=estimate;
    explainEstimates();
    ui.sheet.setFrame_([(W-w)/2,(H-h)/2,w,h]);
    ui.picker.setFrame_([0,2,w,h-154]);
    const date=deadline && deadline>Date.now() ? +deadline : Date.now()+15*60000;
    ui.picker.setDate_(cls('NSDate').dateWithTimeIntervalSince1970_(date/1000));
    ui.explain.setFrame_([8,h-150,w-16,28]);
    ui.change.setFrame_([12,h-116,w-24,44]);
    ui.cancel.setFrame_([12,h-60,(w-32)/2,44]);
    ui.apply.setFrame_([w/2+4,h-60,(w-32)/2,44]);
    win.addSubview_(ui.sheet);
  }
  function clear() {
    if (ui) for (const v of [ui.line,ui.badge,ui.sheet]) v.removeFromSuperview();
    sample=null;
  }
  function update() {
    try {
      if (!active || app.applicationState()!==0) { clear(); return; }
      const q=readQueue();
      if (!q) { clear(); return; }
      if (!ui) ui=setup();
      const f=forecast(q,Date.now());
      const w=Math.min(190,q.W-90), top=Math.max(q.win.safeAreaInsets()[0],q.head.y);
      ui.badge.setFrame_([(q.W-w)/2,top,w,35]);
      ui.badge.setTitle_forState_(f.text,0);
      if (!same(ui.badge.superview(),q.win)) q.win.addSubview_(ui.badge);
      if (f.border>top+35 && f.border<q.H-18) {
        ui.line.setFrame_([16,f.border,q.W-32,2]);
        if (!same(ui.line.superview(),q.win)) q.win.addSubview_(ui.line);
      } else ui.line.removeFromSuperview();
    } catch (e) {
      clear();
      if (!notice) { notice=true; log('Zeitfenster: Warteschlange derzeit nicht verfügbar.',String(e)); }
    }
  }
  if (!hook('UIPageControl',action,(target,original)=>{
    const task=actions.get(target.tag());
    if (!active || !task || !same(task.dest,target)) return original();
    after(0.01,()=>{
      if (!active) return;
      try { task.fn(); } catch (_) { clear(); log('Zeitfenster: Zeitauswahl nicht verfügbar.'); }
    });
  })) return;
  onSwitch(on=>{
    active=!!on;
    if (stop) { stop(); stop=null; }
    clear();
    if (active) { update(); stop=every(1,update); }
  });
  onPrefs(()=>{ sample=null; update(); });
  update(); stop=every(1,update);
})();
