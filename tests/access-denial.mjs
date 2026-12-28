import {test} from 'node:test'
import assert from 'node:assert/strict'
const project='lifeos.session.uablzojcsgjtzcinzogk.supabase.co'
function fixture(){
 const saved=new Map([[project,JSON.stringify({access_token:'current',refresh_token:'refresh',expires:Date.now()+600000,email:'owner@example.invalid',id:'synthetic'})]])
 globalThis.sessionStorage={getItem:k=>saved.get(k)??null,setItem:(k,v)=>saved.set(k,v),removeItem:k=>saved.delete(k)}
 globalThis.window=new EventTarget()
 let denied=0;window.addEventListener('lifeos-access-denied',()=>denied++)
 return {saved,denials:()=>denied}
}
for(const status of [401,403])test('HTTP '+status+' locks the current session before reading an invalid response body',async()=>{
 const f=fixture(),store=await import('../public/store.js?denied-'+status)
 globalThis.fetch=async()=>({ok:false,status,text:async()=>{throw Error('body must not be read')}})
 await assert.rejects(store.membership(),err=>err instanceof store.WorkspaceAccessError&&err.current)
 assert.equal(f.denials(),1)
 assert.equal(f.saved.has(project),false)
 assert.equal(store.accountId(),undefined)
})
test('temporary service or connection failure does not erase a valid session',async()=>{
 const f=fixture(),store=await import('../public/store.js?unavailable')
 globalThis.fetch=async()=>({ok:false,status:503,text:async()=>JSON.stringify({message:'temporary'})})
 await assert.rejects(store.membership(),err=>!(err instanceof store.WorkspaceAccessError))
 assert.equal(f.denials(),0)
 assert.equal(f.saved.has(project),true)
 globalThis.fetch=async()=>{throw Error('offline')}
 await assert.rejects(store.membership(),/Check your connection/)
 assert.equal(f.denials(),0)
 assert.equal(f.saved.has(project),true)
})
test('late authorization denial after sign-out cannot close a newer session or emit another event',async()=>{
 const f=fixture(),store=await import('../public/store.js?stale-denial')
 let finish,entered
 const pending=new Promise(r=>finish=r),started=new Promise(r=>entered=r)
 globalThis.fetch=async()=>{entered();return pending}
 const result=store.membership()
 await started
 store.clearSession()
 finish({ok:false,status:403,text:async()=>''})
 await assert.rejects(result,err=>err instanceof store.WorkspaceAccessError&&!err.current)
 assert.equal(f.denials(),0)
})
test('a refused token renewal clears private session without parsing an invalid body',async()=>{
 const f=fixture()
 const session=JSON.parse(f.saved.get(project));session.expires=Date.now()-1;f.saved.set(project,JSON.stringify(session))
 const store=await import('../public/store.js?renewal-denied')
 globalThis.fetch=async()=>({ok:false,status:401,text:async()=>{throw Error('body must not be read')}})
 await assert.rejects(store.membership(),err=>err instanceof store.WorkspaceAccessError&&err.current)
 assert.equal(f.denials(),1)
 assert.equal(f.saved.has(project),false)
})
