(() => {
  'use strict';
  const app=cls('UIApplication').sharedApplication(), Color=cls('UIColor');
  const targetKind='UIPageControl', action='updateCurrentPageDisplay', base=19380000;
  const actions=new Map();
  let active=true, host=null, root=null, next=base+1, trigger=null, listener=null, geometry='';
  function equal(a,b){return !!(a&&b&&(a===b||a.isEqual_(b)))}
  function view(kind,parent,frame){
    const v=cls(kind).alloc().initWithFrame_(frame);
    if(parent)parent.addSubview_(v);
    return v;
  }
  function receiver(tag){
    const o=view(targetKind,null,[0,0,0,0]);o.setTag_(tag);return o;
  }
  function round(v,n){v.layer().setCornerRadius_(n);v.setClipsToBounds_(true)}
  function button(frame,title,fn,primary=false){
    const v=view('UIButton',root,frame), tag=next++, target=receiver(tag);
    v.setTitle_forState_(title,0);
    v.setTitleColor_forState_(primary?Color.whiteColor():Color.labelColor(),0);
    v.setBackgroundColor_(primary?Color.systemTealColor():Color.tertiarySystemFillColor());
    v.setAccessibilityLabel_(title);
    round(v,Math.min(frame[3]/2,15));
    const label=v.titleLabel();
    label.setFont_(cls('UIFont').systemFontOfSize_weight_(15,0.28));
    label.setAdjustsFontSizeToFitWidth_(true);label.setMinimumScaleFactor_(0.68);
    actions.set(tag,{target,fn});
    v.addTarget_action_forControlEvents_(target,action,64);
    return v;
  }
  function clear(){
    actions.clear();
    if(root)for(const child of root.subviews()||[])child.removeFromSuperview();
  }
  function close(){
    clear(); reset();
    if(root)root.removeFromSuperview();
    geometry='';
  }
  function layout(){
    const [, ,w,h]=host.bounds(),[t,l,b,r]=host.safeAreaInsets()||[0,0,0,0];
    const width=Math.min(570,w-l-r-16),height=h-t-b-12;
    if(width<264||height<175)return close();
    if(!root){
      root=view('UIView',null,[0,0,0,0]);
      root.setBackgroundColor_(Color.secondarySystemBackgroundColor());
      round(root,21);
      whenGone(root,'removeFromSuperview',0);
    }
    const shape=[w,h,t,l,b,r].join('/');
    const resize=!!geometry&&geometry!==shape;geometry=shape;
    if(!root.superview())host.addSubview_(root);
    render([l+(w-l-r-width)/2,t+6,width,height],resize);
  }
  function refresh(){
    try{
      const foreground=active&&app.applicationState()!==2;
      if(foreground && app.applicationState()!==0)return;
      const win=foreground&&(app.keyWindow()||(app.windows()||[]).find(w=>w.isKeyWindow()));
      if(!win || !equal(host,win)){
        if(host && trigger)host.removeGestureRecognizer_(trigger);
        if(host)close();
        host=null;
        if(!win)return;
        if(!listener){
          listener=receiver(base);
          trigger=cls('UILongPressGestureRecognizer').alloc().initWithTarget_action_(listener,action);
          trigger.setNumberOfTouchesRequired_(2);
          trigger.setMinimumPressDuration_(0.55);
          trigger.setCancelsTouchesInView_(false);
          whenGone(trigger,'setEnabled:',0);
        }
        host=win;host.addGestureRecognizer_(trigger);
      }
      if(geometry&&[...host.bounds().slice(2),...host.safeAreaInsets()].join('/')!==geometry)layout();
    }catch(_){close()}
  }
  const entries=[];
  let index=0, collapsed=false, hint='';
  function reset(){entries.length=0;index=0;collapsed=false;hint=''}
  function activate(){collapsed=geometry?!collapsed:false;layout()}
  function insert(){
    const t=cls('UIPasteboard').generalPasteboard().string();
    hint='Kein Text zum Einsetzen';
    if(typeof t==='string' && t.trim()){
      const parts=t.trim().split(/\n+|(?<=\?)\s+/).map(v=>v.trim()).filter(Boolean);
      const filtered=[...new Set(parts)].filter(q=>!entries.some(e=>e.text===q));
      if(!filtered.length)hint='Schon gemerkt';
      else if(entries.length+filtered.length>10||parts.some(q=>q.length>360))hint='Maximal 10 Fragen mit je 360 Zeichen';
      else{
        index=entries.length;
        for(const text of filtered)entries.push({text,done:false});
        hint='';
      }
    }
    layout();
  }
  function render(frame){
    clear();
    const [x,y,w,available]=frame;
    const count=entries.filter(e=>!e.done).length;
    if(collapsed){
      root.setFrame_([x+w-123,y,123,46]);
      button([3,3,117,40],entries.length?count+' offen':'Fragen',()=>{collapsed=false;layout()});
      return;
    }
    const h=Math.min(available,entries.length?247:166);
    root.setFrame_([x,y,w,h]);
    const text=entries[index],top=entries.length?104:54;
    button([8,6,w-112,42],'Fragen einsetzen',insert,true);
    button([w-99,6,43,42],'−',activate).setAccessibilityLabel_('Einklappen');
    button([w-51,6,43,42],'×',close).setAccessibilityLabel_('Fragen verwerfen');
    if(text){
      const size=Math.max(1,Math.floor((w-16)/46)),first=Math.floor(index/size)*size;
      const slots=Math.min(size,entries.length-first);
      for(let j=0;j<slots;j++){
        const n=first+j;
        const b=button([8+j*46,54,42,42],(entries[n].done?'✓':'')+(n+1),()=>{hint='';index=n;layout()},n===index);
        b.setAccessibilityLabel_('Frage '+(n+1)+(entries[n].done?' erledigt':' offen'));
      }
      button([8,h-48,50,42],'‹',()=>{hint='';index=(index+entries.length-1)%entries.length;layout()}).setAccessibilityLabel_('Vorige Frage');
      button([64,h-48,w-128,42],text.done?'Wieder öffnen':'Abhaken',()=>{
        text.done=!text.done;hint='';
        if(text.done){const next=entries.findIndex(e=>!e.done);if(next>=0)index=next}
        layout();
      },!text.done);
      button([w-58,h-48,50,42],'›',()=>{hint='';index=(index+1)%entries.length;layout()}).setAccessibilityLabel_('Nächste Frage');
    }
    const message=view('UITextView',root,[10,top,w-20,h-top-(text?52:8)]);
    message.setEditable_(false);message.setSelectable_(false);
    message.setBackgroundColor_(Color.clearColor());message.setTextColor_(Color.labelColor());
    message.setFont_(cls('UIFont').systemFontOfSize_(16));
    message.setText_(hint||(text?text.text:'Kopiere Fragen aus dem Chat. Tippe auf „Fragen einsetzen“. Eine neue Zeile oder ein Fragezeichen trennt die einzelnen Fragen.'));
  }
  if(!hook(targetKind,action,(v,orig)=>{
    if(!active)return orig();
    try{
      if(equal(v,listener)){
        if(trigger.state()===1 && host && app.applicationState()===0)activate();
        return;
      }
      const entry=actions.get(v.tag());
      if(!entry||!equal(v,entry.target))return orig();
      entry.fn();
    }catch(_){close();log('Antwortteile: Ansicht geschlossen.')}
  }))return;
  onSwitch(enabled=>{active=!!enabled;refresh()});
  every(0.7,refresh);
  refresh();
})();
