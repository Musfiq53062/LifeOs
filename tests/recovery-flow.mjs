import {test} from 'node:test'
import assert from 'node:assert/strict'

// Minimal DOM and transport fakes exercise the real store controller. These
// tests do not open a browser, send email, or contact a Supabase project.
function environment(hash){
 const values=new Map([['lifeos.session',JSON.stringify({
  access_token:'old-token',refresh_token:'old-refresh',id:'previous',
  email:'previous@example.test',expires:Date.now()+600000
 })]])
 globalThis.sessionStorage={getItem:key=>values.get(key)||null,setItem:(key,value)=>values.set(key,value),removeItem:key=>values.delete(key)}
 globalThis.location={hash,origin:'https://lifeos.test',pathname:'/',search:'',reload(){}}
 globalThis.history={replaceState:(state,title,url)=>{assert.equal(url,'/');location.hash=''}}
 const calls=[]
 const controls={
  email:{},status:{},submit:{},cancel:{},next:{value:''},repeat:{value:''}
 }
 const form={elements:{next:controls.next,repeat:controls.repeat},
  querySelector:selector=>({
   '[data-email]':controls.email,'[role=status]':controls.status,
   '.primary':controls.submit,'[type=button]':controls.cancel
  })[selector],
  reset(){controls.next.value='';controls.repeat.value=''}
 }
 const resultParagraph={},resultButton={}
 const app={innerHTML:'',querySelector:selector=>({form,p:resultParagraph,button:resultButton})[selector]}
 globalThis.document={querySelector:selector=>{assert.equal(selector,'#app');return app}}
 globalThis.fetch=async (url,init)=>{
  const path=new URL(url).pathname
  const {method,headers,body}=init
  calls.push({path,method,headers,body})
  // The controller must remove the sensitive URL fragment before contacting
  // the backend, regardless of its outcome.
  assert.equal(location.hash,'')
  const data=method==='GET'&&path==='/auth/v1/user'?{email:'recovery@example.test'}:{}
  return {ok:true,text:async()=>JSON.stringify(data)}
 }
 return {values,calls,controls,app,form,resultParagraph}
}

test('recovery controller isolates the recovery account, validates password and returns to sign in',async()=>{
 const f=environment('#access_token=recovery-token&refresh_token=recovery-refresh&type=recovery')
 const store=await import('../public/store.js?recover-valid')
 assert.equal(await store.handleAuthRedirect(),true)
 assert.equal(f.values.has('lifeos.session'),false)
 assert.equal(f.controls.email.textContent,'Resetting password for recovery@example.test')
 assert.equal(f.calls[0].headers.Authorization,'Bearer recovery-token')
 assert.equal(f.calls.length,1)
 f.controls.next.value='valid-test-password'
 f.controls.repeat.value='not-the-same'
 await f.form.onsubmit({preventDefault(){}})
 assert.equal(f.controls.status.textContent,'Passwords do not match.')
 assert.equal(f.calls.length,1)
 f.controls.repeat.value='valid-test-password'
 await f.form.onsubmit({preventDefault(){}})
 assert.deepEqual(f.calls.map(c=>[c.path,c.method,c.headers.Authorization]),[
  ['/auth/v1/user','GET','Bearer recovery-token'],
  ['/auth/v1/user','PUT','Bearer recovery-token'],
  ['/auth/v1/logout','POST','Bearer recovery-token']
 ])
 assert.deepEqual(JSON.parse(f.calls[1].body),{password:'valid-test-password'})
 assert.ok(f.app.innerHTML.includes('Password updated'))
 assert.ok(f.resultParagraph.textContent.includes('Sign in'))
 assert.equal(f.values.has('lifeos.session'),false)
 assert.equal(f.controls.next.value,'')
 assert.equal(f.controls.repeat.value,'')
})

test('expired recovery redirect is scrubbed and makes no API request',async()=>{
 const f=environment('#type=recovery&error_code=otp_expired')
 const store=await import('../public/store.js?recover-expired')
 assert.equal(await store.handleAuthRedirect(),true)
 assert.equal(location.hash,'')
 assert.ok(f.app.innerHTML.includes('Recovery link unavailable'))
 assert.equal(f.calls.length,0)
})
