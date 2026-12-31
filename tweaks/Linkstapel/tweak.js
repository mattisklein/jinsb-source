// Linkstapel · collect explicitly chosen post URLs in memory, never monitor paste.
(() => {
  'use strict';
  if (cls('NSBundle').mainBundle().bundleIdentifier()!=='com.atebits.Tweetie2') return;
  const app=cls('UIApplication').sharedApplication(), color=cls('UIColor'), font=cls('UIFont');
  const action='updateCurrentPageDisplay', bindings=new Map(), links=[];
  const equal=(a,b)=>a && b && a.isEqual_(b);
  const blue=color.systemBlueColor(), ink=color.labelColor(), white=color.whiteColor();
  let active=true, root=null, win=null, open=false, geometry='', tag=17379100;
  let offer=null, feedback='', revision=0, dim, scrollY=0, scroll=null;
  function post(value) {
    // Match the entire address. No redirects, link resolution or unrelated URLs.
    if (typeof value!=='string' || value.length>2048) return null;
    const m=/^https:\/\/(?:(?:mobile|www)\.)?(?:x|twitter)\.com\/(?:([a-z0-9_]{1,15})\/status|i\/web\/status)\/([1-9]\d{0,21})(?:\/(?:photo|video)\/\d+)?\/?(?:[?#][^\s]*)?$/i.exec(value.trim());
    if (!m) return null;
    const id=m[2], who=m[1]||'i';
    return {id,url:'https://x.com/'+who+'/status/'+id};
  }
  function foreground() {
    if (!active || app.applicationState()!==0) return null;
    const w=app.keyWindow() || (app.windows()||[]).find(x=>x.isKeyWindow());
    return w && !w.isHidden() && w.windowLevel()===0 ? w : null;
  }
  function visible(v) {
    if (!v || !equal(v.window(),win)) return false;
    const [x,y,w,h]=v.convertRect_toView_(v.bounds(),win);
    if (w<1 || h<1 || x< -1 || x+w>dim.w+1 || y<0 || y+h>dim.h+1) return false;
    for (let p=v,n=0;p && n<28;p=p.superview(),n++) {
      if (p.isHidden() || p.alpha()<0.5 || equal(p,root)) return false;
      if (equal(p,win)) return true;
    }
    return false;
  }
  // Restrict URL candidates to the presented share surface containing a visible
  // Copy Link action. Never inspect a timeline, message, editable field or model.
  function sharePost() {
    let vc=win.rootViewController(), presented=vc && vc.presentedViewController();
    if (!presented) return null;
    for (let n=0;n<6 && presented.presentedViewController();n++) presented=presented.presentedViewController();
    const sheet=presented.viewIfLoaded();
    if (!sheet || !visible(sheet)) return null;
    const label=cls('UILabel'), button=cls('UIButton'), field=cls('UITextField'), text=cls('UITextView');
    let copy=false, remaining=140;
    const lines=[];
    function visit(v) {
      if (--remaining<0 || v.isHidden() || v.alpha()<0.5 || v.isKindOfClass_(field) || v.isKindOfClass_(text)) return;
      const isButton=v.isKindOfClass_(button), isLabel=v.isKindOfClass_(label);
      if (isButton || isLabel) {
        if (!visible(v)) return;
        const title=isButton?v.currentTitle():v.text();
        const key=v.accessibilityLabel();
        const match=[title,key].some(s=>typeof s==='string' && /^(?:(?:post[- ]?)?link kopieren|link zum (?:post|tweet) kopieren|copy (?:post |tweet )?link|copy link to (?:post|tweet))$/i.test(s.trim()));
        if (match) { copy=true;lines.push(v.accessibilityValue()); }
        if (isLabel) lines.push(title);
        if (isButton && title) return;
      }
      for (const child of v.subviews()||[]) { if (remaining<=0) break; visit(child); }
    }
    visit(sheet);
    if (!copy || remaining<=0) return null;
    const candidates=lines.map(post).filter(Boolean);
    return candidates.length && candidates.every(c=>c.id===candidates[0].id) ? candidates[0] : null;
  }
  function view(parent,type,rect) {
    const v=cls(type).alloc().initWithFrame_(rect);
    if (parent) parent.addSubview_(v);
    return v;
  }
  function pill(v,r,bg) {
    v.setBackgroundColor_(bg);
    v.layer().setCornerRadius_(r);
    v.setClipsToBounds_(true);
  }
  function text(parent,rect,s,size,tint,center) {
    const v=view(parent,'UILabel',rect);
    v.setText_(s);v.setTextColor_(tint);
    v.setFont_(font.systemFontOfSize_weight_(size,0.22));
    v.setTextAlignment_(center?1:0);
    v.setAdjustsFontSizeToFitWidth_(true);v.setMinimumScaleFactor_(0.68);
    return v;
  }
  function button(parent,rect,title,name,fn,bg,tint) {
    const v=view(parent,'UIButton',rect);
    const target=view(null,'UIPageControl',[0,0,0,0]);
    target.setTag_(++tag);
    bindings.set(tag,{target,fn});
    v.addTarget_action_forControlEvents_(target,action,64);
    v.setAccessibilityLabel_(name);
    if (bg) pill(v,Math.min(22,rect[3]/2),bg);
    if (title) text(v,[2,0,rect[2]-4,rect[3]],title,16,tint||ink,true);
    return v;
  }
  function empty() {
    bindings.clear();
    if (root) for (const v of root.subviews()||[]) v.removeFromSuperview();
    scroll=null;
  }
  function hide() {
    ++revision;open=false;feedback=geometry='';offer=null;scrollY=0;
    if (root) root.removeFromSuperview();
    empty();win=null;
  }
  function message(value) {
    feedback=value;
    render();
    const n=++revision;
    after(2.6,()=>{ if (revision===n && win) {feedback='';render();} });
  }
  function add(p) {
    if (!p) return message('Kein X-Post-Link');
    if (links.some(v=>v.id===p.id)) return message('Schon im Stapel');
    if (links.length>=60) return message('Stapel voll');
    links.push(p);message('Hinzugefügt · '+links.length);
  }
  function insert() {
    let value=null;
    try { value=cls('UIPasteboard').generalPasteboard().string(); } catch (_) {}
    add(post(value));
  }
  function copyAll() {
    if (!links.length) return message('Noch keine Links');
    try {cls('UIPasteboard').generalPasteboard().setString_(links.map(v=>v.url).join('\n'));}
    catch (_) {return message('Kopieren fehlgeschlagen');}
    message(links.length===1?'1 Link kopiert':links.length+' Links kopiert');
  }
  function change(index,move) {
    feedback='';
    if (scroll) scrollY=Math.max(0,scroll.contentOffset()[1]);
    const removed=links.splice(index,1)[0];
    if (move) links.splice(index+move,0,removed);
    render();
  }
  function show(value) {
    revision++;feedback='';scrollY=0;open=value;offer=null;render();
  }
  function panel() {
    const {w,h,top,bottom,left,right}=dim;
    const width=Math.min(480,w-left-right-16), height=Math.min(620,h-top-bottom-12);
    root.setFrame_([0,0,w,h]);
    root.setTag_(17379001); // Identifies the open modal panel to Nur Neues.
    root.setBackgroundColor_(color.blackColor().colorWithAlphaComponent_(0.32));
    root.setAccessibilityViewIsModal_(true);
    button(root,[0,0,w,h],'','Stapel ausblenden',()=>show(false));
    const box=view(root,'UIView',[left+(w-left-right-width)/2,h-bottom-height-5,width,height]);
    pill(box,23,color.systemBackgroundColor());
    text(box,[17,8,width-78,38],'Linkstapel · '+links.length,21,ink);
    button(box,[width-51,5,44,44],'×','Schließen',()=>show(false));
    text(box,[17,48,width-34,22],feedback||'X → Teilen → Link kopieren',14,color.secondaryLabelColor());
    const listH=height-138;
    scroll=view(box,'UIScrollView',[8,75,width-16,listH]);
    const ww=width-16, total=links.length*70;
    scroll.setContentSize_([ww,total]);
    scroll.setContentOffset_([0,Math.min(scrollY,Math.max(0,total-listH))]);
    if (!links.length) text(scroll,[4,0,ww-8,Math.min(listH,60)],'Dein Stapel ist leer.',16,ink,true);
    links.forEach((v,i)=>{
      const y=i*70, n=String(i+1);
      const short=v.url.slice(10).split('/status/')[0];
      text(scroll,[9,y+7,ww-148,24],n+' · '+(short==='i'?'X-Post':'@'+short),15,ink);
      text(scroll,[9,y+31,ww-148,26],v.id,13,color.secondaryLabelColor());
      if (i) button(scroll,[ww-132,y+11,44,44],'↑','Link '+n+' nach oben',()=>change(i,-1),null,blue);
      if (i<links.length-1) button(scroll,[ww-88,y+11,44,44],'↓','Link '+n+' nach unten',()=>change(i,1),null,blue);
      button(scroll,[ww-44,y+11,44,44],'−','Link '+n+' entfernen',()=>change(i,0),null,color.systemRedColor());
      view(scroll,'UIView',[9,y+68,ww-18,0.5]).setBackgroundColor_(color.separatorColor());
    });
    const half=(width-32)/2;
    button(box,[12,height-55,half,44],'Post-Link einsetzen','Post-Link einsetzen',insert,color.secondarySystemBackgroundColor());
    button(box,[20+half,height-55,half,44],'Alle kopieren','Alle kopieren',copyAll,blue,white);
  }
  function render() {
    empty();
    if (open) return panel();
    const {h,left,bottom}=dim;
    const width=feedback?160:offer?184:100;
    root.setTag_(0);
    root.setFrame_([left+12,h-bottom-122,width,44]);
    root.setAccessibilityViewIsModal_(false);
    root.setBackgroundColor_(color.clearColor());
    if (offer && !feedback) {
      const proposed=offer;
      button(root,[0,0,80,44],'+ Post','Post hinzufügen',()=>{
        const current=sharePost();
        if (!current || current.id!==proposed.id) return message('Erneut teilen');
        add(current);
      },blue,white);
    }
    const start=width===184?84:0;
    button(root,[start,0,width-start,44],feedback||'Stapel · '+links.length,'Linkstapel öffnen',
      ()=>show(true),ink,color.systemBackgroundColor());
  }
  function refresh() {
    try {
      if (!active || app.applicationState()===1) return;
      const host=foreground();
      if (!host) { if (win) hide();return; }
      if (win && !equal(host,win)) hide();
      const [, ,w,h]=host.bounds(), [top,left,bottom,right]=host.safeAreaInsets()||[0,0,0,0];
      if (w-left-right<285 || h-top-bottom<230) {if (win) hide();return;}
      if (!root) {
        root=view(null,'UIView',[0,0,0,0]);
        whenGone(root,'setHidden:',1);whenGone(root,'removeFromSuperview',0);
      }
      win=host;dim={w,h,top,left,bottom,right};
      const next=[w,h,top,left,bottom,right].join(',');
      let current=null;
      if (!open) try {current=sharePost();} catch (_) {}
      if (next!==geometry || (current&&current.id)!==(offer&&offer.id)) {
        geometry=next;offer=current;render();
      }
      if (!equal(root.superview(),win)) win.addSubview_(root);
      if (offer && !open) win.bringSubviewToFront_(root);
    } catch (_) { hide(); }
  }
  if (!hook('UIPageControl',action,(target,original)=>{
    const binding=bindings.get(target.tag());
    if (!binding || !active || !equal(target,binding.target)) return original();
    try { if (equal(win,foreground())) binding.fn(); } catch (_) {hide();}
  })) return;
  onSwitch(on=>{active=!!on;if(active) refresh();else {links.length=0;hide();}});
  every(1,refresh);
  refresh();
})();
