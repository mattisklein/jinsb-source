import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { createHash } from 'node:crypto'
import { Script } from 'node:vm'

const read = file => readFileSync(new URL('../' + file, import.meta.url))
const meta = JSON.parse(read('tweaks/Quellen/package.json'))
const script = new Script(read('tweaks/Quellen/tweak.js').toString())
const options = meta.prefs.find(p=>p.key==='action').options

function fixture({initial=0, reset=true, workspace=true}={}) {
  const links = [], logs = []
  let change, toggle, value=initial
  const select = v => { value=v; change() }
  const context = {
    cls(k) {
      if(k==='NSURL') return {URLWithString_:address=>address}
      if(k==='LSApplicationWorkspace') return workspace ? {defaultWorkspace:()=>({
        respondsToSelector_:s=>s==='openURL:', openURL_:url=>{links.push(url);return true}
      })} : null
      if(k==='UIApplication') return {sharedApplication:()=>({
        respondsToSelector_:s=>s==='openURL:options:completionHandler:',
        openURL_options_completionHandler_:url=>links.push(url)
      })}
      throw Error('unexpected service')
    },
    pref:k=>k==='action'?value:null, onPrefs:f=>change=f, onSwitch:f=>toggle=f, log:s=>logs.push(s)
  }
  if(reset)context.setPref=(_,v)=>select(v)
  script.runInNewContext(context)
  return {links,logs,select,toggle,change}
}

test('Quellen opens nothing on startup, duplicate callbacks, switch changes or invalid input',()=>{
  const f=fixture({initial:1})
  f.change();f.toggle(false);f.select(2);f.toggle(true);f.change()
  f.select('https://example.org');f.select(-1);f.select('toString')
  assert.deepEqual(f.links,[])
})

test('the explicit download matches the pinned native release, documented digest and icon',()=>{
  const f=fixture()
  f.select(options[1]);f.select(1)
  assert.equal(f.links.length,2)
  assert.equal(f.links[0],f.links[1])
  const file='addons/Quellen/releases/'+meta.version+'/Quellen.dylib'
  const url = new URL(f.links[0])
  assert.equal(url.origin,'https://raw.githubusercontent.com')
  assert.match(url.pathname,/^\/mattisklein\/jinsb-source\/[0-9a-f]{40}\//)
  assert.ok(url.pathname.endsWith('/'+file))
  const digest = createHash('sha256').update(read(file)).digest('hex')
  assert.ok(read('addons/Quellen/README.md').toString().includes(digest))
  assert.ok(read('README.md').toString().includes(f.links[0]))
  assert.ok(read('addons/Quellen/icon.png').equals(read('tweaks/Quellen/icon.png')))
  assert.deepEqual(f.logs,[])
})

test('older JinSB versions can reopen the instructions by resetting the choice',()=>{
  const f=fixture({reset:false,workspace:false})
  f.select('2');f.change();f.select(options[0]);f.select(options[2])
  assert.deepEqual(f.links,Array(2).fill('https://github.com/mattisklein/jinsb-source/tree/main/addons/Quellen#einrichten'))
  assert.deepEqual(f.logs,[])
})
