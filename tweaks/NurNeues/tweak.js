// Nur Neues · automatic reading boundary in a visible X home timeline.
// No model calls, history, file storage or reading offscreen cells.
(() => {
  'use strict';
  if (cls('NSBundle').mainBundle().bundleIdentifier()!=='com.atebits.Tweetie2') return;
  const app=cls('UIApplication').sharedApplication(), color=cls('UIColor'), font=cls('UIFont');
  const same=(a,b)=>a && b && a.isEqual_(b);
  const title=v=>typeof v==='string'?v.trim():'';
  const compact=s=>title(s).toLowerCase().replace(/[^a-zäöü]/g,'');
  const action='startAnimating', tag=17381101, blue=color.systemBlueColor();
  let active=true, state=null, line=null, jump=null, receiver=null, caption=null;
  let clock=0;
  function rect(v,win) {
    if (!v || !same(v.window(),win)) return null;
    const r=v.convertRect_toView_(v.bounds(),win);
    if (!r || r[2]<=0 || r[3]<=0) return null;
    const [, ,w,h]=win.bounds();
    if (r[0]+r[2]<=0 || r[0]>=w || r[1]+r[3]<=0 || r[1]>=h) return null;
    for (let p=v,n=0;p && n<28;p=p.superview(),n++) {
      if (p.isHidden() || p.alpha()<0.3) return null;
      if (same(p,win)) return r;
    }
    return null;
  }
  function tab(text) {
    const s=compact(text);
    return /^(foryou|fürdich)$/.test(s)?'you':/^(following|folgeich)$/.test(s)?'following':'';
  }
  // Accept known home identifiers or the actual two home tabs at the top.
  // Never infer that a list is a timeline from its size alone.
  function header(win,w,h) {
    const tabs=new Set();
    let chosen='', edge=0;
    for (const kind of ['UIButton','UILabel']) {
      const items=views(kind)||[];
      for (let i=0;i<Math.min(72,items.length);i++) {
        const v=items[i], r=rect(v,win);
        if (!r || r[1]<0 || r[1]+r[3]>Math.min(h*0.35,190) || r[2]>w*0.78) continue;
        const key=tab(kind==='UILabel'?v.text():v.currentTitle())||tab(v.accessibilityLabel());
        if (!key) continue;
        tabs.add(key);
        if ((kind==='UIButton' && v.isSelected()) || (Number(v.accessibilityTraits())&2)) chosen=key;
        edge=Math.max(edge,r[1]+r[3]);
      }
      if (tabs.size===2) break;
    }
    return tabs.size===2?{name:chosen||'home',edge}:null;
  }
  function findFeed(win) {
    const [, ,w,h]=win.bounds(), options=[];
    for (const kind of ['UITableView','UICollectionView']) {
      for (const list of (views(kind)||[]).slice(0,12)) {
        const box=rect(list,win);
        if (!box || box[2]<w*0.72 || box[3]<h*0.42 || box[0]>w*0.1 || box[0]+box[2]<w*0.9) continue;
        const id=compact(list.accessibilityIdentifier());
        if (/(messages?|conversation|search|profile|notification|inbox|detail|bookmarks|replies)/.test(id)) continue;
        const name=/^(hometimeline|hometimelineview|timelinehome|homefeed|hometimelinecollectionview)$/.test(id)?'home':
          /^(foryoutimeline|hometimelineforyou)$/.test(id)?'you':
          /^(followingtimeline|hometimelinefollowing)$/.test(id)?'following':'';
        const cells=list.visibleCells()||[];
        if (!cells.length) continue;
        options.push({list,box,name,cells});
      }
    }
    if (!options.length) return null;
    let feed=options.find(v=>v.name);
    const head=feed?null:header(win,w,h);
    if (!feed && !head) return null;
    if (!feed) {
      // A horizontal pager can contain another full-width vertical list.
      const vertical=options.filter(v=>v.list.contentSize()[0]<=v.box[2]+2);
      if (vertical.length!==1) return null;
      feed=vertical[0];feed.name=head.name;
    }
    const insets=feed.list.adjustedContentInset()||[0,0,0,0];
    const top=Math.max(head?head.edge:0,feed.box[1]+insets[0],win.safeAreaInsets()[0]);
    const y=feed.list.contentOffset()[1];
    return {...feed,win,top,y,position:y+insets[0],insets};
  }
  function keyOf(cell,win) {
    const id=title(cell.accessibilityIdentifier());
    if (/(?:sponsored|promoted|advert|suggest|message|pinned)/i.test(id)) return '';
    const match=/^(?:tweet|post|status)(?:cell)?[.\s:_-]+(\d{7,22})$|^https:\/\/(?:www\.)?(?:x|twitter)\.com\/[a-z\d_]+\/status\/(\d{7,22})\/?$/i.exec(id);
    if (match) return 'post-'+(match[1]||match[2]);
    // Some views expose only a grouped VoiceOver label. Keep a short-lived
    // fingerprint, not labels, handles, URLs or text from the post.
    let values=[title(cell.accessibilityLabel()).slice(0,1200)], budget=42;
    if (!values[0].includes('@') || values[0].length<25) {
      const labels=cls('UILabel');
      function visit(v) {
        if (--budget<0 || same(v,line) || v.isHidden() || v.alpha()<0.3) return;
        if (v.isKindOfClass_(labels)) {
          if (rect(v,win)) values.push(title(v.text()).slice(0,480));
          return;
        }
        for (const child of v.subviews()||[]) {if (budget<=0) break;visit(child);}
      }
      visit(cell);
    }
    const text=values.join(' ').trim();
    if (/\b(?:anzeige|gesponsert|angepinnt|promoted|sponsored|pinned)\b/i.test(text)) return '';
    const author=/(?:^|[\s,])(@[a-z0-9_]{1,15})\b/i.exec(text);
    if (!author) return '';
    const body=text.slice(author.index+author[0].length)
      .replace(/^[\s·•,.-]*(?:vor\s*)?\d+\s*(?:sekunden?|seconds?|minutes?|minuten?|mins?|stunden?|hours?|std|tage?|days?|[smhd])(?:\s*ago)?\b/i,'')
      .split(/(?:\d+[.,]?\d*\s*(?:antworten|replies|reposts?|likes?|views|aufrufe)\b)/i)[0]
      .replace(/[\s\W_]+/g,'').slice(0,110);
    if (body.length<10) return '';
    const value=author[1]+body;
    let h=5381;
    for (let i=0;i<value.length;i++) h=(Math.imul(h,33)^value.charCodeAt(i))>>>0;
    return 'row-'+h;
  }
  function rowsOf(f) {
    const rows=[];
    for (const cell of f.cells.slice(0,12)) {
      const r=rect(cell,f.win);
      if (!r || r[2]<f.box[2]*0.68 || r[3]<62 || r[1]+r[3]<f.top+25) continue;
      const key=keyOf(cell,f.win);
      if (key) rows.push({cell,key,y:r[1],width:r[2]});
    }
    return rows.sort((a,b)=>a.y-b.y);
  }
  function detach() {
    if (line && line.superview()) line.removeFromSuperview();
    if (jump && jump.superview()) jump.removeFromSuperview();
  }
  function clear() {detach();state=null;}
  function view(kind,frame) {
    const v=cls(kind).alloc().initWithFrame_(frame);
    whenGone(v,'setHidden:',1);whenGone(v,'removeFromSuperview',0);
    return v;
  }
  function label(parent,text,frame) {
    const l=cls('UILabel').alloc().initWithFrame_(frame);
    l.setText_(text);l.setTextAlignment_(1);l.setTextColor_(color.whiteColor());
    l.setFont_(font.systemFontOfSize_weight_(13,0.35));l.setBackgroundColor_(blue);
    l.layer().setCornerRadius_(frame[3]/2);l.setClipsToBounds_(true);
    parent.addSubview_(l);
    return l;
  }
  function showLine(row) {
    if (!line) {
      line=view('UIView',[0,0,1,2]);line.setBackgroundColor_(blue);
      line.setUserInteractionEnabled_(false);
      caption=label(line,'Letzter Stand',[0,0,110,22]);
    }
    line.setFrame_([0,0,row.width,2]);
    caption.setFrame_([(row.width-110)/2,0,110,22]);
    if (!same(line.superview(),row.cell)) row.cell.addSubview_(line);
    if (jump && jump.superview()) jump.removeFromSuperview();
  }
  function showJump(f) {
    if (line && line.superview()) line.removeFromSuperview();
    if (state.target===null || !receiver) {
      if (jump && jump.superview()) jump.removeFromSuperview();
      return;
    }
    if (!jump) {
      jump=view('UIButton',[0,0,124,44]);
      jump.setAccessibilityLabel_('Zur Grenze');
      jump.addTarget_action_forControlEvents_(receiver,action,64);
      label(jump,'Zur Grenze',[0,3,124,38]);
    }
    const [, ,w,h]=f.win.bounds(), [top,,bottom,right]=f.win.safeAreaInsets();
    jump.setFrame_([w-right-136,Math.max(top+9,h-bottom-190),124,44]);
    if (!same(jump.superview(),f.win)) f.win.addSubview_(jump);
  }
  function go() {
    if (!state || state.target===null || app.applicationState()!==0) return;
    const f=findFeed(state.win);
    if (!f || !same(state.list,f.list) || state.name!==f.name) return;
    const limit=f.list.contentSize()[1]+f.insets[2]-f.box[3];
    const destination=Math.max(-f.insets[0],Math.min(limit,state.target));
    f.list.setContentOffset_animated_([f.list.contentOffset()[0],destination],true);
  }
  function covered(win) {
    // Linkstapel is optional. Its expanded panel covers the timeline just like
    // a presented sheet. Don't inspect or place jump controls over either one.
    return win.rootViewController().presentedViewController() ||
      (win.subviews()||[]).some(v=>v.tag()===17379001 && !v.isHidden());
  }
  function update(f) {
    if (!state || !same(state.list,f.list) || state.name!==f.name || !same(state.win,f.win)) {
      clear();
      state={list:f.list,name:f.name,win:f.win,topKey:'',atTop:false,anchor:'',target:null,armed:null,previous:false,settle:0};
    }
    const s=state;
    const refreshing=f.list.refreshControl();
    const pulling=f.list.isDragging() && f.position < -46;
    const loading=!!(pulling || (refreshing && refreshing.isRefreshing()));
    const moving=f.list.isDragging() || f.list.isDecelerating();
    const near=f.position<=18;
    const rows=rowsOf(f), current=rows[0] && rows[0].key;
    if (loading && !s.previous) {
      const anchor=s.topKey || current;
      if (anchor) s.armed={anchor,until:clock+13};
    }
    s.previous=loading;
    if (loading || !current) { detach(); return; }
    if (s.armed && clock>s.armed.until) s.armed=null;
    if (!moving && near) {
      // Multiple batches from one refresh must not replace its boundary.
      const prior=s.armed?s.armed.anchor:s.atTop && clock>s.settle?s.topKey:'';
      // A custom refresh without UIRefreshControl must also have kept the
      // previous first post in view below a new one. Merely scrolling isn't new.
      if (prior && prior!==current && (s.armed || rows.slice(1).some(row=>row.key===prior))) {
        s.anchor=prior;s.target=null;s.armed=null;s.settle=clock+5;
      }
    }
    if (!moving) {s.topKey=current;s.atTop=near;}
    else s.atTop=false;
    const hit=rows.filter(row=>row.key===s.anchor);
    if (!s.anchor || hit.length>1) return detach();
    if (hit.length===1) {
      const row=hit[0];
      s.target=f.y+row.y-f.top;
      if (row.y>=f.top-2 && row.y<f.win.bounds()[3]-28) return showLine(row);
    }
    showJump(f);
  }
  function tick() {
    if (!active) return;
    clock++;
    try {
      if (app.applicationState()!==0) return clear();
      const win=app.keyWindow() || (app.windows()||[]).find(w=>w.isKeyWindow());
      if (!win || win.windowLevel()!==0 || covered(win)) return detach();
      const f=findFeed(win);
      if (f) update(f);else detach();
    } catch (_) { clear(); }
  }
  // Distinct from Linkstapel's UIPageControl action. Unrelated native indicators
  // always use their original animation, including X's own refresh spinner.
  if (hook('UIActivityIndicatorView',action,(obj,original)=>{
    if (!active || !receiver || obj.tag()!==tag || !same(obj,receiver)) return original();
    try {go();} catch (_) {clear();}
  })) {
    receiver=cls('UIActivityIndicatorView').alloc().initWithActivityIndicatorStyle_(100);
    receiver.setTag_(tag);
  }
  onSwitch(on=>{active=!!on;if(active) tick();else clear();});
  every(0.65,tick);
  tick();
})();
