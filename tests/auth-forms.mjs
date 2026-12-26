import {test} from 'node:test'
import assert from 'node:assert/strict'
function setup(){
 const fields={email:{value:'',reportValidity:()=>true},password:{},link:{},next:{},repeat:{}}
 const nodes=new Map()
 const get=k=>{if(!nodes.has(k))nodes.set(k,{});return nodes.get(k)}
 const form={elements:fields,querySelector:get,querySelectorAll:()=>[],reset(){}}
 const app={querySelector:k=>k==='form'?form:get(k)}
 globalThis.document={querySelector:()=>app}
 const saved=new Map()
 globalThis.sessionStorage={getItem:k=>saved.get(k),setItem:(k,v)=>saved.set(k,v),removeItem:k=>saved.delete(k)}
 globalThis.location={origin:'https://example.test',reload(){}}
 const requests=[]
 const email='member@example.test'
 globalThis.fetch=async(url,options)=>{
  const endpoint=new URL(url).pathname.split('/').at(-1)
  requests.push([endpoint,JSON.parse(options.body||'{}')])
  const data=endpoint==='user'?{email}:endpoint==='token'||endpoint==='verify'?{access_token:'test',refresh_token:'test',expires_in:3600,user:{email,id:'test'}}:{}
  return {ok:true,text:async()=>JSON.stringify(data)}
 }
 return {get,form,fields,saved,requests,email,app,submit:()=>form.onsubmit({preventDefault(){}})}
}
test('existing login and new registration use separate endpoints and preserve password whitespace',async()=>{
 const f=setup(),store=await import('../public/store.js?forms')
 await store.account('register',f.email)
 f.fields.repeat.value=f.fields.password.value=' fake test value '
 await f.submit()
 assert.equal(f.requests[0][0],'signup')
 assert.equal(f.saved.size,0)
 await f.get('[data-mode]').onclick()
 f.fields.password.value=' fake test value '
 await f.submit()
 assert.deepEqual(f.requests[1],['token',{email:f.email,password:' fake test value '}])
 assert.equal(f.saved.size,1)
})
test('direct recovery verifies the email and never saves a recovery session',async()=>{
 const f=setup(),store=await import('../public/store.js?recoverlink')
 await store.account('login',f.email)
 f.get('[data-link]').onclick()
 const origin=(await import('node:fs')).readFileSync(new URL('../public/store.js',import.meta.url),'utf8').match(/const url='([^']+)'/)[1]
 f.fields.link.value=origin+'/auth/v1/verify?type=recovery&token='+'a'.repeat(64)
 await f.submit()
 assert.deepEqual(f.requests.map(r=>r[0]),['verify','user'])
 assert.equal(f.fields.link.value,'')
 assert.match(f.app.innerHTML,/Choose a new password/)
 assert.equal(f.saved.size,0)
})
