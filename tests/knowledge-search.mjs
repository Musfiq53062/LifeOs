import {test} from 'node:test'
import assert from 'node:assert/strict'
import {webcrypto} from 'node:crypto'
import {searchRecords,searchIndex,linkedRecords,extractText,provenance,compareVersions} from '../public/knowledge-search.js'
if(!globalThis.crypto)globalThis.crypto=webcrypto
const version=(text,n=1)=>({name:'test.md',date:'2026-12-28',size:Buffer.byteLength(text),version:n,data:'data:text/markdown;base64,'+Buffer.from(text).toString('base64')})
test('all query words and exact folder/tag filters work, preference excluded',()=>{
 const index=searchIndex([{id:'1',title:'Research note',type:'Note',folder:'Lab',tags:'ML, CV',notes:'Study details'},{id:'2',type:'Note',title:'Research other',folder:'Other',tags:'ML'},{type:'Preferences',title:'Research'}])
 assert.deepEqual(searchRecords(index,{query:'research study',folder:'lab',tag:'cv'}).map(x=>x.row.id),['1'])
 assert.equal(searchRecords(index,{query:'research absent'}).length,0)
})
test('bidirectional graph traversal deduplicates cycles and limits depth',()=>{
 const rows=[{id:'a',type:'Note',linkedIds:['b']},{id:'b',type:'Note',linkedIds:['c']},{id:'c',type:'Note',linkedIds:['a','d']},{id:'d',type:'Note'}]
 assert.equal(linkedRecords(rows,'a',1).length,2)
 assert.equal(linkedRecords(rows,'a',2).length,3)
})
test('checksum and text comparison reject invalid versions and handle changed bytes',async()=>{
 const a=version('first\nsecond\nlast'),b=version('first\nchanged\nlast',2)
 assert.equal(extractText(a),'first\nsecond\nlast')
 assert.equal((await provenance(a)).sha256.length,64)
 const c=await compareVersions(a,b);assert.equal(c.identical,false)
 assert.deepEqual(c.textChanges.removed,['second']);assert.deepEqual(c.textChanges.added,['changed'])
 assert.equal((await compareVersions(a,a)).identical,true)
 assert.throws(()=>extractText({...a,size:0}),/Invalid/)
 assert.equal(extractText({name:'paper.pdf',size:5,data:'data:application/pdf;base64,'+btoa('%PDF-')}),null)
})
