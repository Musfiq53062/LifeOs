import {test} from 'node:test'
import assert from 'node:assert/strict'

// Match the browser's project-scoped Storage interface; legacy sessions are removed
// during module initialization, before any access token can be used.
const projectKey='lifeos.session.uablzojcsgjtzcinzogk.supabase.co'
const fixture={access_token:'mock',refresh_token:'refresh',expires:Date.now()+600000,email:'owner@example.invalid',id:'mock'}
function memoryStorage(entries){
 const data=new Map(entries)
 return {
  getItem:key=>data.get(key)??null,
  setItem:(key,value)=>data.set(key,String(value)),
  removeItem:key=>data.delete(key)
 }
}

test('owner import sends no personal data and accepts a repeat visit',async()=>{
 globalThis.sessionStorage=memoryStorage([
  [projectKey,JSON.stringify(fixture)],
  ['lifeos.session',JSON.stringify({...fixture,access_token:'legacy'})]
 ])
 const store=await import('../public/store.js?owner')
 assert.equal(sessionStorage.getItem('lifeos.session'),null)
 assert.equal(store.accountId(),'mock')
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

test('owner import rejects legacy-only and malformed project sessions without a request',async()=>{
 globalThis.sessionStorage=memoryStorage([
  ['lifeos.session',JSON.stringify(fixture)],
  [projectKey,JSON.stringify({...fixture,refresh_token:null})]
 ])
 const store=await import('../public/store.js?owner-invalid')
 assert.equal(sessionStorage.getItem('lifeos.session'),null)
 assert.equal(sessionStorage.getItem(projectKey),null)
 assert.equal(store.accountId(),undefined)
 let requests=0
 globalThis.fetch=async()=>{requests++;throw Error('Unexpected request')}
 await assert.rejects(store.importOwnerRecords(),/Session closed/)
 assert.equal(requests,0)
})
