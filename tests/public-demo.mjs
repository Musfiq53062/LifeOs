import {test} from 'node:test'
import assert from 'node:assert/strict'
import {demoSteps,demoLabel,clampStep,demoPanel,renderDemo,bindDemo} from '../public/demo.js'
import {visitorView} from '../public/visitor.js'

test('synthetic demo is explicitly separate from research claims',()=>{
 assert.equal(demoSteps.length,6)
 assert.match(demoLabel,/Synthetic workflow/)
 assert.match(demoLabel,/not actual research evidence/)
 const rendered=renderDemo()
 assert.match(rendered,/role="tablist"/)
 assert.match(rendered,/Selections are not saved/)
 assert.equal((rendered.match(/role="tab"/g)||[]).length,6)
 assert.match(demoPanel(1),/no papers or made-up citation counts/)
 assert.match(demoPanel(3),/Not run · no measured outcomes/)
 assert.match(demoPanel(4),/No verified results/)
 assert.match(demoPanel(5),/No publication claim/)
 assert.equal(clampStep(-1),0)
 assert.equal(clampStep(1.5),0)
 assert.equal(clampStep(999),0)
 assert.equal(demoPanel(NaN),demoPanel(0))
 assert.doesNotMatch(rendered,/<input|<textarea|<form|data-save|https?:\/\//)
})

test('stage interaction only changes panel and keyboard focus',()=>{
 let focused=-1
 const tabs=demoSteps.map((_,index)=>({attrs:{},setAttribute(k,v){this.attrs[k]=v},focus(){focused=index}}))
 const panel={attrs:{},innerHTML:'',setAttribute(k,v){this.attrs[k]=v}}
 const root={querySelectorAll:s=>s==='[data-demo-step]'?tabs:[],querySelector:s=>s==='#demo-step-panel'?panel:null}
 bindDemo(root)
 tabs[3].onclick()
 assert.match(panel.innerHTML,/Experiment run|Make the experiment reproducible/)
 assert.equal(tabs[3].attrs['aria-selected'],'true')
 assert.equal(tabs[3].tabIndex,0)
 assert.equal(tabs[0].attrs['aria-selected'],'false')
 assert.equal(panel.attrs['aria-labelledby'],'demo-tab-3')
 let prevented=false
 tabs[3].onkeydown({key:'End',preventDefault(){prevented=true}})
 assert.equal(focused,5)
 assert.equal(tabs[5].tabIndex,0)
 assert.equal(prevented,true)
 assert.match(panel.innerHTML,/No publication claim/)
 tabs[5].onkeydown({key:'ArrowDown',preventDefault(){}})
 assert.equal(focused,0)
 assert.equal(tabs[0].tabIndex,0)
 assert.match(panel.innerHTML,/Research question|Start with a question/)
})

test('visitor tour has section landmarks and one explicit sign-in control without private calls',()=>{
 const app={innerHTML:''}
 const admin={}
 const originalDoc=globalThis.document
 const originalFetch=globalThis.fetch
 let called=false,opened=false
 globalThis.fetch=()=>{called=true;throw new Error('network must not be called')}
 globalThis.document={title:'',querySelector:selector=>selector==='#app'?app:admin}
 try{
  visitorView(()=>opened=true,true)
  assert.equal(called,false)
  assert.match(app.innerHTML,/Public view · Read only/)
  assert.match(app.innerHTML,/does not have administrator access/)
  for(const section of ['public-main','tour','features','architecture'])assert.match(app.innerHTML,new RegExp('id="'+section+'"'))
  assert.equal((app.innerHTML.match(/data-admin/g)||[]).length,1)
  assert.match(app.innerHTML,/Synthetic example · No results/)
  assert.match(app.innerHTML,/No personal records/)
  assert.doesNotMatch(app.innerHTML,/data-save|Create account|Request access|<input|<textarea|https?:\/\//)
  admin.onclick()
  assert.equal(opened,true)
 }finally{globalThis.document=originalDoc;globalThis.fetch=originalFetch}
})

test('public offline shell is explicit opt-in and removable, never automatically installed', async()=>{
 const enable={},remove={},status={}
 const admin={}
 const controls={'[data-offline-enable]':enable,'[data-offline-remove]':remove,'[data-offline-status]':status}
 const app={innerHTML:'',querySelector:s=>controls[s],querySelectorAll:()=>[]}
 const saved={}
 for(const key of ['document','window','navigator','location','caches'])saved[key]=Object.getOwnPropertyDescriptor(globalThis,key)
 const set=(key,value)=>Object.defineProperty(globalThis,key,{value,writable:true,configurable:true})
 let registered=0,unregistered=0,cleared=[]
 set('document',{querySelector:selector=>selector==='#app'?app:admin})
 set('window',{isSecureContext:true})
 set('location',{origin:'https://example.invalid'})
 set('caches',{async match(url){assert.equal(url,'https://example.invalid/offline.html');return {ok:true}},async keys(){return ['unrelated-cache','lifeos-public-shell-v1']},async delete(key){cleared.push(key)}})
 const registration={active:null,waiting:null,installing:null,async unregister(){unregistered++;return true}}
 set('navigator',{serviceWorker:{async register(path,options){assert.equal(path,'/service-worker.js');assert.equal(options.scope,'/');registered++;registration.active={scriptURL:'https://example.invalid/service-worker.js',state:'activated'};return registration},async getRegistrations(){return [registration]}}})
 try{
  visitorView(()=>{})
  assert.equal(registered,0)
  assert.equal(unregistered,0)
  await enable.onclick()
  assert.equal(registered,1)
  assert.match(status.textContent,/Private workspace|private workspace/)
  assert.equal(enable.disabled,false)
  await remove.onclick()
  assert.equal(unregistered,1)
  assert.deepEqual(cleared,['lifeos-public-shell-v1'])
  assert.match(status.textContent,/removed/)
 }finally{for(const [key,descriptor] of Object.entries(saved)){if(descriptor)Object.defineProperty(globalThis,key,descriptor);else delete globalThis[key]}}
})
