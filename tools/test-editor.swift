// Run from the repository root with: swift tools/test-editor.swift
import Cocoa
import WebKit
class EditorTest: NSObject, WKNavigationDelegate {
    var web: WKWebView!
    var result: Bool?
    func run() throws {
        let code = try String(contentsOfFile: "tweaks/Versandkopie/tweak.js", encoding: .utf8)
        let literal = String(code.components(separatedBy: "const editor=")[1].components(separatedBy:";\n")[0])
        let source = try JSONDecoder().decode(String.self, from: Data(literal.utf8))
        let settings = WKWebViewConfiguration()
        settings.websiteDataStore = .nonPersistent()
        web = WKWebView(frame: CGRect(x: 0,y: 0,width: 360,height: 710),configuration: settings)
        web.navigationDelegate = self
        web.loadHTMLString(source,baseURL:nil)
        let deadline = Date().addingTimeInterval(18)
        while result == nil && Date() < deadline {
            RunLoop.main.run(until: Date().addingTimeInterval(0.05))
        }
        guard result == true else {print("Editor test failed or timed out");exit(1)}
    }
    func webView(_ webView: WKWebView, didFinish navigation: WKNavigation!) {
        let inspect = """
        const source=document.createElement('canvas');
        source.width=430;source.height=890;
        const ink=source.getContext('2d');
        ink.fillStyle='rgb(255,32,0)';ink.fillRect(0,0,430,890);
        const sample=await new Promise(r=>source.toBlob(r));
        const dt=new DataTransfer();
        dt.items.add(new File([sample],'fixture.png',{type:'image/png'}));
        await document.getElementById('file').onchange({target:{files:dt.files}});
        if(!original || c.hidden) throw Error('import failed');
        const b=c.getBoundingClientRect();
        if(b.width<100||b.height<200) throw Error('canvas clipped '+JSON.stringify(b));
        const pt=(x,y)=>({pointerId:1,clientX:b.x+b.width*x,clientY:b.y+b.height*y});
        const draw=(a,z)=>{down={id:1,p:pos(a)};c.onpointermove(z);c.onpointerup(z)};
        draw(pt(0.7,0.8),pt(0.3,0.2));
        draw(pt(0.02,0.02),pt(0.13,0.13));$('undo').click();
        $('review').click();
        for(let i=0;!blob && i<100;i++)await new Promise(r=>setTimeout(r,20));
        if(!blob || blob.type!=='image/png')throw Error('PNG failed');
        const check=new Image();
        check.src=URL.createObjectURL(blob);await check.decode();
        ink.drawImage(check,0,0);
        const pixel=(x,y)=>Array.from(ink.getImageData(x,y,1,1).data);
        for(let y=178;y<712;y++)for(let x=129;x<301;x++){
          const [r,g,b,a]=pixel(x,y);
          if(r+g+b!==0||a!==255)throw Error('transparent or unmasked pixel');
        }
        if(pixel(25,25)[0]<240)throw Error('undo failed');
        if(check.width!==430||check.height!==890)throw Error('dimensions');
        $('back').click();
        if(blob || c.hidden || $('review').disabled)throw Error('reset');
        return 'PNG 430 × 890. Verified 91,848 opaque black pixels, undo, dimensions and review.';
        """
        webView.callAsyncJavaScript(inspect,arguments:[:],in:nil,in:.page) { outcome in
            switch outcome {
            case .success(let value):print(value);self.result=true
            case .failure(let error):print(error as NSError);self.result=false
            }
        }
    }
}
_ = NSApplication.shared
try EditorTest().run()
