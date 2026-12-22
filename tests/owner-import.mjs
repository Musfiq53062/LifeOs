import {test} from 'node:test'
import assert from 'node:assert/strict'
test('owner import sends no personal data and accepts a repeat visit',async()=>{
 globalThis.sessionStorage={getItem:()=>JSON.stringify({access_token:'mock',refresh_token:'refresh',expires:Date.now()+600000,email:'owner@example.invalid',id:'mock'})}
 const store=await import('../public/store.js?owner')
 let count=2
 globalThis.fetch=async(url,init)=>{
  assert.equal(new URL(url).pathname,'/rest/v1/rpc/import_owner_records')
  assert.equal(init.method,'POST')
  assert.equal(init.body,'{}')
  assert.equal(init.headers.Authorization,'Bearer mock')
  assert.equal(init.cache,'no-store')
  return {ok:true,text:async()=>JSON.stringify(count)}
 }
 assert.equal(await store.importOwnerRecords(),2)
 count=0
 assert.equal(await store.importOwnerRecords(),0)
 count=null
 await assert.rejects(store.importOwnerRecords(),/confirm import/)
})
