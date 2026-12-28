import {test} from 'node:test'
import assert from 'node:assert/strict'
const project='lifeos.session.uablzojcsgjtzcinzogk.supabase.co'
const identity={id:'mock',email:'owner@example.invalid'}
function setup(){
 const saved=new Map([[project,JSON.stringify({access_token:'expired',refresh_token:'refresh',expires:Date.now()-1000,...identity})]])
 globalThis.sessionStorage={getItem:k=>saved.get(k)??null,setItem:(k,v)=>saved.set(k,v),removeItem:k=>saved.delete(k)}
 let resolve
 const pending=new Promise(r=>resolve=r)
 const requests=[]
 globalThis.fetch=async(url,init)=>{
   const path=new URL(url).pathname
   requests.push({path,token:init.headers.Authorization})
   if(path==='/auth/v1/token')return pending
   return {ok:true,text:async()=>JSON.stringify(0)}
 }
 return {saved,requests,complete:(user=identity)=>resolve({ok:true,text:async()=>JSON.stringify({access_token:'new',refresh_token:'new-refresh',expires_in:3600,user})})}
}
test('concurrent operations share one refresh and use the renewed token',async()=>{
 const f=setup(),store=await import('../public/store.js?refresh-shared')
 const a=store.importOwnerRecords(),b=store.importOwnerRecords()
 f.complete()
 assert.deepEqual(await Promise.all([a,b]),[0,0])
 assert.equal(f.requests.filter(r=>r.path==='/auth/v1/token').length,1)
 assert.equal(f.requests.filter(r=>r.token==='Bearer new').length,2)
})
test('sign-out during refresh cannot import records or restore the session',async()=>{
 const f=setup(),store=await import('../public/store.js?refresh-logout')
 const a=store.importOwnerRecords()
 store.clearSession()
 f.complete()
 await assert.rejects(a,/Session closed/)
 assert.equal(f.requests.length,1)
 assert.equal(f.saved.has(project),false)
})
test('refresh cannot switch accounts or send an authenticated workspace request',async()=>{
 const f=setup(),store=await import('../public/store.js?refresh-identity')
 const a=store.importOwnerRecords()
 f.complete({id:'different',email:'another@example.invalid'})
 await assert.rejects(a,/session|account/i)
 assert.equal(f.requests.length,1)
 assert.equal(f.saved.has(project),false)
})
test('a late page cannot refill revisions after sign-out',async()=>{
 const f=setup(),store=await import('../public/store.js?late-page')
 let entered,finish
 const waiting=new Promise(r=>entered=r),response=new Promise(r=>finish=r)
 const original=globalThis.fetch
 globalThis.fetch=async(url,init)=>{
  if(new URL(url).pathname==='/rest/v1/workspace_feed'){entered();return response}
  return original(url,init)
 }
 const listing=store.list()
 f.complete()
 await waiting
 store.clearSession()
 finish({ok:true,text:async()=>JSON.stringify([])})
 await assert.rejects(listing,/Session closed/)
 assert.equal(f.saved.has(project),false)
})
