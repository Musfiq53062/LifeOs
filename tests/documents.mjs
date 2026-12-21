import {test} from 'node:test'
import assert from 'node:assert/strict'
import {render,validVersion,preview} from '../public/knowledge.js'

test('document list enters the shared editor through the history-loading path',()=>{
 const doc={id:'a',type:'Document',title:'Paper',date:'2026-12-01',filename:'paper.pdf'}
 const callbacks=new Map(),edits=[]
 render({page:'Documents',rows:[doc],esc:String,edit:(...args)=>edits.push(args),
  button:(label,callback)=>{callbacks.set(label,callback);return label}})
 callbacks.get('Paper')()
 assert.deepEqual(edits,[['Document',doc]])
})
test('missing content is not a downloadable version and text preview is escaped',()=>{
 assert.equal(validVersion({name:'paper.pdf'}),false)
 assert.equal(validVersion({name:'paper.pdf',data:'javascript:alert(1)'}),false)
 const esc=s=>s.replaceAll('<','&lt;').replaceAll('>','&gt;')
 const valid={name:'notes.txt',data:'data:text/plain;base64,'+btoa('<script>')}
 assert.equal(validVersion(valid),true)
 assert.ok(preview(valid,esc).includes('&lt;script&gt;'))
 assert.ok(!preview(valid,esc).includes('<script>'))
 assert.equal(preview({name:'notes.txt',data:'data:text/plain;base64,x'},esc),'Preview unavailable')
})
test('document history index requests no content and individual version is filtered by its number',async()=>{
 const session={access_token:'test-token',refresh_token:'test-refresh',email:'a@example.test',id:'test-user',expires:Date.now()+600000}
 globalThis.sessionStorage={getItem:()=>JSON.stringify(session),removeItem(){}}
 const calls=[]
 globalThis.fetch=async(url)=>{
  const u=new URL(url);calls.push(u)
  const data=u.searchParams.has('version_no')?[{version:3,name:'paper.pdf',size:4,date:'2026-12-21',data:'data:application/pdf;base64,AA=='}]:
   [{version:3,name:'paper.pdf',size:4,date:'2026-12-21'}]
  return {ok:true,text:async()=>JSON.stringify(data)}
 }
 const store=await import('../public/store.js?document-test')
 const index=await store.fileVersionIndex('doc-id')
 assert.equal(index[0].data,undefined)
 assert.ok(!calls[0].searchParams.get('select').includes('content'))
 assert.equal(calls[0].searchParams.get('document_id'),'eq.doc-id')
 const version=await store.fileVersion('doc-id',3)
 assert.ok(version.data.startsWith('data:application/pdf;'))
 assert.equal(calls[1].searchParams.get('version_no'),'eq.3')
 assert.equal(calls[1].searchParams.get('document_id'),'eq.doc-id')
 await assert.rejects(store.fileVersion('doc-id',0),/Invalid file version/)
 assert.equal(calls.length,2)
})
