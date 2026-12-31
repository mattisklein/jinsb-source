(() => {
  'use strict';
  const app=cls('UIApplication').sharedApplication(), Color=cls('UIColor');
  const targetKind='UIRefreshControl', action='endRefreshing', base=19370000;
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
          trigger=cls('UITapGestureRecognizer').alloc().initWithTarget_action_(listener,action);
          trigger.setNumberOfTouchesRequired_(2);
          trigger.setNumberOfTapsRequired_(2);
          trigger.setCancelsTouchesInView_(false);
          whenGone(trigger,'setEnabled:',0);
        }
        host=win;host.addGestureRecognizer_(trigger);
      }
      if(geometry&&[...host.bounds().slice(2),...host.safeAreaInsets()].join('/')!==geometry)layout();
    }catch(_){close()}
  }
  // Only an explicit selection in the system picker can provide an image.
  // Local HTML. No external URL, network input, message bridge or automatic send.
  const editor="<!doctype html>\n<html lang=\"de\">\n<meta charset=\"utf-8\">\n<meta name=\"viewport\" content=\"width=device-width,initial-scale=1,viewport-fit=cover\">\n<meta http-equiv=\"Content-Security-Policy\" content=\"default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src blob: data:; connect-src 'none'; base-uri 'none'; form-action 'none'\">\n<title>Versandkopie</title>\n<style>\n*{box-sizing:border-box}body{margin:0;color:#f6faf8;background:#101b1b;font:16px -apple-system,system-ui,sans-serif}\nmain{height:100vh;height:100dvh;display:flex;flex-direction:column;max-width:760px;margin:auto;padding:12px 14px;gap:12px}\nh1{font-size:25px;letter-spacing:-.7px;margin:0}p{margin:0;line-height:1.35;color:#c0d8d0;font-size:15px}\nsection{min-height:0;display:grid;place-items:center;flex:1;background:#1a292a;border-radius:20px;overflow:hidden;padding:7px;position:relative}\ncanvas{display:block;touch-action:none;user-select:none;-webkit-touch-callout:none;max-width:100%;max-height:100%}\nbutton,label{border:0;background:#293f3e;color:white;border-radius:15px;padding:12px 9px;min-height:45px;font:600 15px -apple-system,system-ui,sans-serif;cursor:pointer;flex:1;text-align:center}\nbutton:disabled{opacity:.42}.cta{color:#102a24;background:#79efd1}nav{display:flex;gap:8px}#stage{min-width:0;min-height:0;overflow:auto;width:100%;height:100%;position:absolute;inset:0;display:grid;place-items:center}\nimg{display:block;height:auto;max-width:100%;max-height:100%;-webkit-touch-callout:default}#stage.zoom{display:block}#stage.zoom img{width:200%;max-width:none;max-height:none}\n[hidden]{display:none!important}#start{text-align:center;padding:24px}#start strong{display:block;font-size:20px;margin-bottom:8px}\n@media(max-height:400px){h1{display:none}main{gap:6px;padding:5px 12px}p{font-size:13px}}\n</style>\n<main>\n<h1>Versandkopie</h1>\n<p id=\"info\" role=\"status\">Wähle einen Screenshot. Das Original bleibt unverändert.</p>\n<section><div id=\"start\"><strong>Bild abdecken</strong><p>Ziehe schwarze Rechtecke über private Stellen. Anschließend prüfst du eine neue PNG-Kopie.</p></div>\n<canvas id=\"canvas\" hidden></canvas><div id=\"stage\" hidden><img alt=\"Gerenderte Kopie zur Prüfung\" id=\"result\"></div></section>\n<nav id=\"edit\"><label class=\"cta\" for=\"file\">Bild wählen</label><input id=\"file\" type=\"file\" accept=\"image/png,image/jpeg,image/heic,image/webp\" hidden><button id=\"undo\" disabled>Zurück</button><button id=\"review\" disabled>Prüfen</button></nav>\n<nav id=\"finish\" hidden><button id=\"back\">Bearbeiten</button><button id=\"zoom\">2×</button><button class=\"cta\" id=\"copy\">Kopieren</button></nav>\n</main>\n<script>\n'use strict';\nconst $=s=>document.getElementById(s),c=$('canvas'),ctx=c.getContext('2d',{alpha:false}),message=s=>$('info').textContent=s;\nlet original=null,masks=[],down=null,editing=0,blob=null,url=null;\nfunction resetExport(){\n if(url)URL.revokeObjectURL(url);\n blob=null;url=null;$('result').removeAttribute('src');$('stage').classList.remove('zoom');$('zoom').textContent='2×';\n $('stage').hidden=$('finish').hidden=true;$('edit').hidden=false;c.hidden=!original;\n}\nfunction fit(){\n if(!original)return;\n const box=c.parentElement;\n const scale=Math.min((box.clientWidth-16)/c.width,(box.clientHeight-16)/c.height);\n c.style.width=(c.width*scale)+'px';c.style.height=(c.height*scale)+'px';\n}\nfunction render(extra){\n ctx.fillStyle='white';ctx.fillRect(0,0,c.width,c.height);ctx.drawImage(original,0,0,c.width,c.height);\n ctx.fillStyle='#000000';\n for(const r of masks)ctx.fillRect(...r);\n if(extra)ctx.fillRect(...extra);\n $('undo').disabled=$('review').disabled=!masks.length;\n}\nfunction pos(e){\n const b=c.getBoundingClientRect();\n return [(e.clientX-b.left)*c.width/b.width,(e.clientY-b.top)*c.height/b.height];\n}\nfunction rect(a,b){\n const pad=2;\n const l=Math.floor(Math.min(a[0],b[0]))-pad,t=Math.floor(Math.min(a[1],b[1]))-pad;\n return [l,t,Math.ceil(Math.max(a[0],b[0]))+pad-l,Math.ceil(Math.max(a[1],b[1]))+pad-t];\n}\n$('file').onchange=async e=>{\n const f=e.target.files[0];e.target.value=''; if(!f)return;\n const i=new Image(),s=URL.createObjectURL(f),revision=++editing;\n try{\n  i.src=s;await i.decode();if(revision!==editing)return;\n  if(!i.naturalWidth||i.naturalWidth*i.naturalHeight>16000000)throw Error();\n  original=i;masks=[];down=null;resetExport();c.width=i.naturalWidth;c.height=i.naturalHeight;\n  $('start').hidden=true;fit();render();message('Ziehe über jede private Stelle. Lass rundherum etwas Platz.');\n }catch{message('Bild nicht lesbar oder zu groß. Wähle einen Screenshot bis 16 Megapixel.')}\n finally{URL.revokeObjectURL(s)}\n};\nc.onpointerdown=e=>{if(!original||down)return;c.setPointerCapture(e.pointerId);down={p:pos(e),id:e.pointerId}};\nc.onpointermove=e=>{if(down&&down.id===e.pointerId)render(rect(down.p,pos(e)))};\nc.onpointerup=e=>{\n if(!down||down.id!==e.pointerId)return;\n const r=rect(down.p,pos(e));down=null;\n if(r[2]>6&&r[3]>6)masks.push(r);render();\n};\nc.onpointercancel=c.onlostpointercapture=()=>{if(down){down=null;render()}};\n$('undo').onclick=()=>{masks.pop();render()};\n$('review').onclick=()=>{\n if(!masks.length||down)return;\n const revision=++editing;render();$('edit').hidden=true;\n c.toBlob(b=>{\n  if(revision!==editing)return;\n  if(!b){$('edit').hidden=false;message('Kopie konnte nicht erstellt werden.');return}\n  blob=b;url=URL.createObjectURL(b);$('result').src=url;\n  c.hidden=true;$('stage').hidden=$('finish').hidden=false;\n  message('Prüfe die Abdeckungen bei 2×. Zum Kopieren kannst du auch das fertige Bild gedrückt halten.');\n },'image/png');\n};\n$('zoom').onclick=()=>{$('zoom').textContent=$('stage').classList.toggle('zoom')?'1×':'2×'};\n$('back').onclick=()=>{editing++;resetExport();fit();render();message('Abdeckungen anpassen und erneut prüfen.')};\n$('copy').onclick=async()=>{\n if(!blob)return;\n try{await navigator.clipboard.write([new ClipboardItem({'image/png':blob})]);message('PNG kopiert. Schließe die Ansicht und setze das Bild in deinen Chat ein.')}\n catch{message('Halte die fertige Kopie gedrückt und wähle „Kopieren“.')}\n};\nwindow.onresize=fit;\n</script>\n</html>\n";
  let web=null;
  function reset(){web=null}
  function activate(){if(!geometry)layout()}
  function render(frame,resize){
    const [,,width,height]=frame;
    root.setFrame_(frame);
    if(resize&&web){web.setFrame_([0,50,width,height-50]);return;}
    clear();
    button([10,5,96,40],'Schließen',close);
    if(!cls('WKWebView')){
      const note=button([8,64,width-16,55],'WebKit ist nicht verfügbar',close);
      return;
    }
    const config=cls('WKWebViewConfiguration').alloc().init();
    config.setWebsiteDataStore_(cls('WKWebsiteDataStore').nonPersistentDataStore());
    web=cls('WKWebView').alloc().initWithFrame_configuration_([0,50,width,height-50],config);
    web.setOpaque_(false);
    web.setBackgroundColor_(Color.blackColor());
    root.addSubview_(web);
    web.loadHTMLString_baseURL_(editor,null);
  }
  if(!hook(targetKind,action,(v,orig)=>{
    if(!active)return orig();
    try{
      if(equal(v,listener)){
        if(trigger.state()===3 && host && app.applicationState()===0)activate();
        return;
      }
      const entry=actions.get(v.tag());
      if(!entry||!equal(v,entry.target))return orig();
      entry.fn();
    }catch(_){close();log('Versandkopie: Ansicht geschlossen.')}
  }))return;
  onSwitch(enabled=>{active=!!enabled;refresh()});
  every(0.7,refresh);
  refresh();
})();
