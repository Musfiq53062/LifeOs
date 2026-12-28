import {encode,decode} from './records.js'
import {authMessage,emailVerification,readAuthRedirect,passwordError,recoveryClient} from './recovery.js'
const url='https://uablzojcsgjtzcinzogk.supabase.co'
// Public browser identifier. The database enforces ownership on every request.
const apikey='sb_publishable_mq4hAk9Ako_-WqUHv4Q2Uw_xbkgVvcD'
const key='lifeos.session.'+new URL(url).hostname
const destination=()=>location.hostname==='localhost'||location.hostname==='127.0.0.1'
 ? location.origin : 'https://lifeos-musfiq53062.vercel.app'
let session=null
try{
 sessionStorage.removeItem('lifeos.session')
 const saved=JSON.parse(sessionStorage.getItem(key)||'null')
 if(saved && typeof saved.access_token==='string' && typeof saved.refresh_token==='string' && typeof saved.id==='string' && typeof saved.email==='string' && Number.isFinite(saved.expires))session=saved
 else if(saved!==null)sessionStorage.removeItem(key)
}catch{
 session=null
}
let versions=new Map()
let writing=0, generation=0, sessionEpoch=0
export const busy=()=>writing>0
export function accountId(){return session?.id}
export function clearSession(){keep(null);versions.clear();generation++}
export function revisionOf(id){return versions.get(id)}
export const cloud=Boolean(session)

function keep(value,renewal=false){
 if(!renewal)sessionEpoch++
 session=value && {access_token:value.access_token,refresh_token:value.refresh_token,
   expires:Date.now()+value.expires_in*1000,email:value.user.email,id:value.user.id}
 if(session)sessionStorage.setItem(key,JSON.stringify(session))
 else sessionStorage.removeItem(key)
}
async function request(path,method='GET',data,token){
 const headers={apikey,'Content-Type':'application/json'}
 if(token)headers.Authorization='Bearer '+token
 if(path.startsWith('/rest')&&method!=='GET')headers.Prefer='return=representation'
 let res
 try{
   res=await fetch(url+path,{method,headers,cache:'no-store',credentials:'omit',redirect:'error',
     signal:AbortSignal.timeout(method==='GET'?30000:90000),body:JSON.stringify(data)})
 }catch{
   throw Error(method==='GET'?'Unable to reach LifeOS. Check your connection and retry.':'Connection interrupted. Refresh and check your changes before trying again.')
 }
 const body=await res.text()
 let result=null
 if(body){
   try{result=JSON.parse(body)}
   catch{throw Error('Unexpected server response. Please try again.')}
 }
 if(!res.ok&&path.startsWith('/rest/')){
   if(result?.code==='23505')throw Error('This entry already exists. Refresh and check for duplicates.')
   if(result?.code==='23503')throw Error('A linked item changed. Refresh and check the references.')
   if(res.status===401){if(session?.access_token===token){clearSession();location.reload()}throw Error('Your session expired. Please sign in.')}
   if(res.status===403)throw Error('Access denied. Check your approval status.')
   if(result?.code!=='P0001')throw Error('Unable to complete the request. Check the fields and refresh before retrying.')
 }
 if(!res.ok&&path.startsWith('/auth/')&&res.status===422&&result?.error_code==='email_address_not_authorized')
   throw Error('Email delivery is restricted. Ask the administrator to configure an email provider.')
 if(!res.ok)throw Error((path.startsWith('/auth/')&&authMessage(result?.error_code,res.status))||result?.msg||result?.error_description||result?.message||'Request failed. Check your connection.')
 return result
}
let refreshing
async function access(){
 if(!session)throw Error('Session closed.')
 const epoch=sessionEpoch
 if(session.expires<Date.now()+60000){
   if(refreshing?.epoch!==epoch){
     const current=session
     const pending={epoch}
     pending.promise=request('/auth/v1/token?grant_type=refresh_token','POST',{refresh_token:current.refresh_token}).then(data=>{
       if(!session||sessionEpoch!==epoch)throw Error('Session closed.')
       if(data?.user?.id!==current.id||typeof data?.user?.email!=='string'||!data.user.email||
          typeof data.access_token!=='string'||!data.access_token||typeof data.refresh_token!=='string'||!data.refresh_token||
          !Number.isFinite(data.expires_in)||data.expires_in<=0){
         clearSession()
         throw Error('Unable to verify renewed session. Please sign in again.')
       }
       keep(data,true)
     }).catch(e=>{
       if(sessionEpoch===epoch&&/expired|invalid refresh|refresh token|session not found/i.test(e.message)){clearSession();location.reload()}
       throw e
     }).finally(()=>{if(refreshing===pending)refreshing=null})
     refreshing=pending
   }
   await refreshing.promise
 }
 if(!session||sessionEpoch!==epoch)throw Error('Session closed.')
 return session.access_token
}
async function readPages(resource,query,limit=100){
 const result=[],epoch=sessionEpoch
 for(;;){
   if(sessionEpoch!==epoch)throw Error('Session closed.')
   const path='/rest/v1/'+resource+'?'+query+'&limit='+limit+'&offset='+result.length
   const batch=await request(path,'GET',undefined,await access())
   if(sessionEpoch!==epoch)throw Error('Session closed.')
   if(!Array.isArray(batch))throw Error('Invalid server response. Refresh to try again.')
   result.push(...batch)
   if(batch.length<limit)return result
 }
}
export async function importOwnerRecords(){
 const count=await request('/rest/v1/rpc/import_owner_records','POST',{},await access())
 if(!Number.isInteger(count)||count<0)throw Error('Unable to confirm import.')
 return count
}
export async function list(canApply=()=>true){
 const start=generation
 const entries=await readPages('workspace_feed','select=*&order=id.asc')
 if(!canApply()||writing||generation!==start)return null
 const rows=entries.map(decode)
 versions=new Map(entries.map(r=>[r.id,r.revision]))
 return rows
}
export async function changed(){
 const entries=await readPages('workspace_feed','select=id,revision&order=id.asc',500)
 return entries.length!==versions.size||entries.some(r=>versions.get(r.id)!==r.revision)
}
async function write(fn){
 writing++
 generation++
 try{return await fn()}
 finally{generation++;writing--}
}
export function batch(items){
 if(!items.length||items.length>1000)throw Error('Select between 1 and 1,000 changes.')
 return write(async()=>{
   const count=await request('/rest/v1/rpc/save_workspace_batch','POST',{items},await access())
   if(count!==items.length)throw Error('Unable to confirm changes. Reload the workspace.')
 })
}
export function updateMany(rows){
 return batch(rows.map(row=>{
   const revision=versions.get(row.id)
   if(!revision)throw Error('Refresh before editing these records.')
   return encode(row,revision)
 }))
}
export async function fileVersionIndex(id){
 const rows=await readPages('document_versions','select=version:version_no,name,date:uploaded_on,size&document_id=eq.'+encodeURIComponent(id)+'&order=version_no.desc')
 if(!rows.length)throw Error('Document unavailable. Check access and reload.')
 return rows
}
export async function fileVersion(id,version){
 if(!Number.isInteger(version)||version<1)throw Error('Invalid file version.')
 const path='/rest/v1/document_versions?select=version:version_no,name,date:uploaded_on,size,data:content&document_id=eq.'+
  encodeURIComponent(id)+'&version_no=eq.'+version+'&limit=1'
 const rows=await request(path,'GET',undefined,await access())
 if(rows.length!==1)throw Error('Version unavailable. Check access and reload.')
 return rows[0]
}
export async function fileHistory(id){
 const rows=await readPages('document_versions','select=name,date:uploaded_on,size,data:content&document_id=eq.'+encodeURIComponent(id)+'&order=version_no.desc',1)
 if(!rows.length)throw Error('Document unavailable. Check access and reload.')
 return rows
}
async function persist(payload){
 const revision=await request('/rest/v1/rpc/save_workspace_record','POST',{payload},await access())
 if(!Number.isInteger(revision))throw Error('Missing record revision. Reload before retrying.')
 if(revision===0)versions.delete(payload.id)
 else versions.set(payload.id,revision)
}
export const put=row=>write(()=>persist(encode(row,versions.get(row.id))))
export const drop=row=>write(()=>persist({id:row.id,type:row.type,revision:versions.get(row.id),action:'delete'}))

export async function account(mode="login",email=""){
 if(cloud){
   if(!confirm('Sign out of '+session.email+' and close your workspace?'))return
   try{await request('/auth/v1/logout?scope=local','POST',undefined,await access())}
   catch{alert('Could not revoke the remote session. Removing the session from this tab.')}
   window.dispatchEvent(new Event('lifeos-logout'))
   clearSession()
   location.reload()
   return
 }
 const registering=mode==="register"
 const modal=document.querySelector('#app')
 modal.innerHTML=`<div class="welcome">
 <div class="scenery" aria-hidden="true">
   <div class="identity"><img alt="" width="36" height="36" src="orbit.svg">LifeOS</div>
   <div class="welcome-copy"><span class="eyebrow">Personal workspace</span><h2>Make room<br>for what matters.</h2>
   <p>Plan your day, follow your projects and keep your research close.</p></div>
   <div class="sky-caption"><span class="north">✦</span> Today &nbsp; / &nbsp; Projects &nbsp; / &nbsp; Library</div>
 </div>
 <div class="gate"><form class="stack auth-card">
 <div class="identity mobile"><img alt="" width="32" height="32" src="orbit.svg">LifeOS</div>
 <div class="switcher"><button type="button" data-signin aria-pressed="${!registering}">Sign in</button><button type="button" data-create aria-pressed="${registering}">Create account</button></div>
 <div><h1>${registering?'Create your account':'Welcome back'}</h1>
 <p>${registering?'Verify your email to request admin approval.':'Sign in to your private LifeOS workspace.'}</p></div>
 <label>Email<input type="email" placeholder="you@example.com" required name="email" autocapitalize="none" autocomplete="username"></label>
 <label>Password<input type="password" placeholder="${registering?'At least 12 characters':'Your password'}" name="password" required autocomplete="${registering?'new-password':'current-password'}" ${registering?'minlength="12"':''}></label>
 ${registering?'<label>Confirm password<input type="password" name="repeat" autocomplete="new-password" required minlength="12"></label>':''}
 <div class="spread"><label class="row"><input type="checkbox" data-show>Show password</label>
 ${registering?'':'<button class="link" type="button" data-reset>Forgot password?</button>'}</div>
 <div role="status" aria-live="polite"></div><button class="primary" type="submit">${registering?'Request access':'Open workspace'} <span aria-hidden="true">→</span></button>
 ${registering?'':'<button type="button" data-magic>Email me a sign-in link</button>'}
 <button type="button" class="link switch-mode" data-mode>${registering?'Back to sign in':'New to LifeOS? Create account'}</button>
 <details><summary>Email confirmation help</summary>
 <p>Enter your email above to request another confirmation. You can also verify an unopened link here.</p>
 <div class="row"><button class="plain" type="button" data-confirm>Resend confirmation</button>
 <button class="link" type="button" data-link>Use an email link</button></div></details>
 </form></div></div>`
 const form=modal.querySelector('form')
 form.elements.email.value=email
 form.querySelector('[data-show]').onchange=e=>{
  for(const name of ['password','repeat'])if(form.elements[name])form.elements[name].type=e.target.checked?'text':'password'
 }
 form.querySelector('[data-signin]').onclick=()=>{if(registering)account('login',form.elements.email.value)}
 form.querySelector('[data-create]').onclick=()=>{if(!registering)account('register',form.elements.email.value)}
 form.querySelector('[data-mode]').onclick=()=>account(registering?'login':'register',form.elements.email.value)
 form.querySelector('[data-link]').onclick=()=>verifyEmailLink(form.elements.email.value)
 if(!registering)form.querySelector('[data-magic]').onclick=async event=>{
   const input=form.elements.email
   if(!input.reportValidity())return
   const button=event.currentTarget,status=form.querySelector('[role=status]')
   button.disabled=true
   status.textContent='Requesting a sign-in link…'
   try{
     await request('/auth/v1/otp?redirect_to='+encodeURIComponent(destination()),'POST',{email:input.value.trim(),create_user:false})
     status.textContent='Check your email for a one-time link. New here? Choose Create account first.'
   }catch(err){status.textContent=err.message}
   finally{button.disabled=false}
 }
 form.querySelector('[data-confirm]').onclick=async event=>{
  const input=form.elements.email
  if(!input.reportValidity())return
  const button=event.currentTarget,status=form.querySelector('[role=status]')
  button.disabled=true
  status.textContent='Requesting confirmation…'
  try{
   await request('/auth/v1/resend?redirect_to='+encodeURIComponent(destination()),'POST',{type:'signup',email:input.value.trim()})
   status.textContent='If verification is pending, check your latest email. Already verified? Sign in or reset your password.'
  }catch(err){status.textContent=err.message}
  finally{button.disabled=false}
 }
 if(!registering)form.querySelector('[data-reset]').onclick=()=>requestReset(form.elements.email.value)

 form.onsubmit=async e=>{
  e.preventDefault()
  const signup=registering
  const fields={email:form.elements.email.value.trim(),password:form.elements.password.value}
  const status=form.querySelector('[role=status]')
  status.textContent='Connecting…'
  form.querySelectorAll('button').forEach(b=>b.disabled=true)
  try{
   if(signup){
     const issue=passwordError(fields.password,form.elements.repeat.value)
     if(issue)throw Error(issue)
   }
   const data=await request('/auth/v1/'+(signup?'signup?redirect_to='+encodeURIComponent(destination()):'token?grant_type=password'),'POST',fields)
   if(!data.access_token){
    form.elements.password.value=''
    if(form.elements.repeat)form.elements.repeat.value=''
    status.textContent='Check your inbox for a confirmation link. Registering again does not change an existing password. Use Back to sign in, then Forgot password? if needed.'
    return
   }
   keep(data)
   location.reload()
  }catch(err){status.textContent=err.message}
  finally{form.querySelectorAll('button').forEach(b=>b.disabled=false)}
 }

}

function requestReset(email=''){
 const app=document.querySelector('#app')
 app.innerHTML=`<form class="entry panel stack"><h1>LifeOS</h1><h2>Reset your password</h2>
 <p>Enter the email you registered with. We'll send a recovery link if the account exists.</p>
 <label>Email<input type="email" required name="email" autocomplete="username"></label>
 <div role="status"></div><div class="row"><button class="primary">Send recovery link</button><button type="button">Back to sign in</button></div><button type="button" data-link>Use an email link</button></form>`
 const form=app.querySelector('form')
 form.elements.email.value=email
 form.querySelector('[type=button]').onclick=()=>account('login',form.elements.email.value)
 form.querySelector('[data-link]').onclick=()=>verifyEmailLink(form.elements.email.value)
 form.onsubmit=async event=>{
  event.preventDefault()
  const status=form.querySelector('[role=status]'),submit=form.querySelector('.primary')
  submit.disabled=true
  status.textContent='Sending…'
  try{
   await recoveryClient(request,destination()).send(form.elements.email.value.trim())
   status.textContent='If an account exists, check your inbox. If links open localhost, copy the newest unopened link and select Use an email link here.'
  }catch(err){
   status.textContent=err.message.startsWith('Too many')?err.message:'Unable to send the recovery email. Please try again later.'
  }finally{submit.disabled=false}
 }
}

export async function handleAuthRedirect(){
 const redirect=readAuthRedirect(location.hash)
 const fragment=new URLSearchParams(location.hash.slice(1))
 if(!redirect)return false
 // Remove credentials before rendering or awaiting any network requests.
 history.replaceState(null,'',location.pathname+location.search)
 if(redirect.kind==='confirmation'){
  const type=fragment.get('type')
  if(['signup','magiclink','invite'].includes(type)&&fragment.get('access_token')){
    return confirmIdentity({
      access_token:fragment.get('access_token'),refresh_token:fragment.get('refresh_token'),
      expires_in:Number(fragment.get('expires_in'))
    })
  }
  if(cloud)return false
  await account()
  document.querySelector('#app [role=status]').textContent='Link unavailable. Request a fresh email or sign in.'
  return true
 }
 return recoveryScreen(redirect)
}

// A link can open in a different browser or profile. Clear its URL first,
// verify it with this project, and never switch accounts silently.
async function confirmIdentity(data){
 const app=document.querySelector('#app')
 const client=recoveryClient(request,destination())
 let user
 try{user=await client.identity(data.access_token)}catch{}
 if(!user?.email||!user?.id||!user.email_confirmed_at){
   app.innerHTML='<section class="entry panel stack"><h1>Link unavailable</h1><p>Use the most recent email or request a fresh link.</p><button>Back to LifeOS</button></section>'
   app.querySelector('button').onclick=()=>location.reload()
   return true
 }
 app.innerHTML=`<section class="entry panel stack"><h1>LifeOS</h1><h2>Email verified</h2><p data-email></p>
 <p>If this is your account, continue to LifeOS. You can also set a password for future sign-ins.</p>
 <button class="primary" data-continue>Continue to LifeOS</button>
 <button data-setup>Set a password</button><button class="link" data-cancel>Use another account</button></section>`
 app.querySelector('[data-email]').textContent=user.email
 const enter=app.querySelector('[data-continue]')
 enter.hidden=!data.refresh_token||!Number.isFinite(data.expires_in)||data.expires_in<=0
 const expires=Date.now()+Math.min(data.expires_in,3600)*1000
 enter.onclick=()=>{
   keep({...data,user,expires_in:Math.max(0,(expires-Date.now())/1000)})
   location.reload()
 }
 app.querySelector('[data-setup]').onclick=()=>recoveryScreen({kind:'recovery',token:data.access_token},true)
 app.querySelector('[data-cancel]').onclick=async()=>{
   clearSession()
   try{await client.revoke(data.access_token)}catch{}
   location.reload()
 }
 return true
}
async function recoveryScreen(redirect,setup=false){
 // A recovery email may belong to a different account than the previous
 // workspace. Do not load the previous workspace or persist recovery tokens.
 keep(null)
 const app=document.querySelector('#app')
 const client=recoveryClient(request,destination())
 function failed(){
  app.innerHTML='<section class="entry panel stack"><h1>LifeOS</h1><h2>Recovery link unavailable</h2><p>This link may be expired or invalid. Request another link from the sign-in screen.</p><button>Back to sign in</button></section>'
  app.querySelector('button').onclick=()=>location.reload()
 }
 if(redirect.kind!=='recovery'){failed();return true}
 let user
 try{user=await client.identity(redirect.token)}
 catch{failed();return true}
 if(typeof user?.email!=='string'||!user.email){failed();return true}
 app.innerHTML=`<form class="entry panel stack"><h1>LifeOS</h1><h2>Choose a new password</h2>
 <p data-email></p>
 <label>New password<input required minlength="12" autocomplete="new-password" name="next" type="password"></label>
 <label>Repeat password<input required minlength="12" autocomplete="new-password" name="repeat" type="password"></label>
 <div role="status"></div><div class="row"><button class="primary">Update password</button><button type="button">Cancel</button></div></form>`
 const form=app.querySelector('form')
 form.querySelector('[data-email]').textContent=(setup?'Setting a password for ':'Resetting password for ')+user.email
 const status=form.querySelector('[role=status]'),submit=form.querySelector('.primary'),cancel=form.querySelector('[type=button]')
 cancel.onclick=async()=>{
  cancel.disabled=true;submit.disabled=true
  try{await client.revoke(redirect.token)}catch{}
  location.reload()
 }
 form.onsubmit=async event=>{
  event.preventDefault()
  const password=form.elements.next.value
  const error=passwordError(password,form.elements.repeat.value)
  if(error){status.textContent=error;return}
  submit.disabled=true;cancel.disabled=true
  status.textContent='Updating…'
  try{
   await client.update(redirect.token,password)
  }catch(error){
   status.textContent=error.message
   submit.disabled=false;cancel.disabled=false
   return
  }
  form.reset()
  let revoked=true
  try{await client.revoke(redirect.token)}catch{revoked=false}
  app.innerHTML='<section class="entry panel stack"><h1>LifeOS</h1><h2>Password updated</h2><p></p><button class="primary">Sign in</button></section>'
  app.querySelector('p').textContent=revoked?'Sign in with your new password to continue.':'Password updated. The recovery session could not be revoked remotely; sign in with your new password.'
  app.querySelector('button').onclick=()=>location.reload()
 }
 return true
}

const columns='user_id,email,verified,is_admin,status,requested_at,decided_at'
export async function membership(){
 if(!session?.id)throw Error('Sign out and sign in again to refresh your account.')
 const rows=await request('/rest/v1/access_requests?select='+columns+'&user_id=eq.'+encodeURIComponent(session.id),'GET',undefined,await access())
 return rows[0]
}
export async function directory(){
 return readPages('users','select='+columns+'&order=requested_at.desc,user_id.asc')
}
export async function decide(row,status){
 const filter='&user_id=eq.'+encodeURIComponent(row.user_id)+'&status=eq.'+encodeURIComponent(row.status)
 const changed=await request('/rest/v1/access_requests?select=user_id,status'+filter,'PATCH',{status},await access())
 if(changed.length!==1)throw Error('No update was made. Refresh the list and check your permissions.')
}

// Passwords go directly to Supabase Auth and never through the workspace API.
export function changePassword(){
 const modal=document.querySelector('#modal')
 modal.innerHTML=`<form class="stack"><h2>Change password</h2>
 <label>New password<input name="next" type="password" autocomplete="new-password" minlength="12" required></label>
 <label>Repeat password<input name="repeat" type="password" autocomplete="new-password" minlength="12" required></label>
 <p role="status">Use at least 12 characters.</p>
 <div class="row"><button class="primary">Update password</button><button type="button">Cancel</button></div></form>`
 const form=modal.querySelector('form')
 const status=form.querySelector('[role=status]')
 const submit=form.querySelector('.primary')
 const cancel=form.querySelector('[type=button]')
 cancel.onclick=()=>modal.close()
 modal.addEventListener('close',()=>form.reset(),{once:true})
 form.onsubmit=async event=>{
   event.preventDefault()
   const password=form.elements.next.value
   const error=passwordError(password,form.elements.repeat.value)
   if(error){
     status.textContent=error
     return
   }
   submit.disabled=true
   status.textContent='Updating…'
   try{
     await request('/auth/v1/user','PUT',{password},await access())
     form.reset()
     form.querySelectorAll('label').forEach(label=>label.hidden=true)
     submit.hidden=true
     cancel.textContent='Close'
     status.textContent='Password updated.'
   }catch(error){
     status.textContent=error.message
     submit.disabled=false
   }
 }
 modal.showModal()
}


function verifyEmailLink(email){
 const app=document.querySelector('#app')
 app.innerHTML=`<form class="entry panel stack" autocomplete="off">
 <h1>LifeOS</h1><h2>Use an email link</h2>
 <p>Copy the link address from the newest unopened LifeOS confirmation or reset email. Only use an email you requested. Never share the link.</p>
 <label>Your email<input name="email" type="email" required autocomplete="email"></label>
 <label>Unopened email link<input name="link" type="password" autocomplete="off" required></label>
 <div role="status"></div><button class="primary" type="submit">Verify link</button>
 <button type="button">Back to sign in</button></form>`
 const form=app.querySelector('form'),status=form.querySelector('[role=status]')
 form.elements.email.value=email
 form.querySelector('[type=button]').onclick=()=>account('login',form.elements.email.value)
 form.onsubmit=async e=>{
  e.preventDefault()
  const payload=emailVerification(form.elements.link.value,url)
  form.elements.link.value=''
  if(!payload){status.textContent='Use the original LifeOS link from your email. A browser address or an opened link will not work.';return}
  const address=form.elements.email.value.trim().toLowerCase()
  form.querySelectorAll('button,input').forEach(el=>el.disabled=true)
  status.textContent='Verifying…'
  try{
   const data=await request('/auth/v1/verify','POST',payload)
   if(!data?.access_token||!data.user?.email||data.user.email.toLowerCase()!==address){
    if(data?.access_token)await recoveryClient(request,destination()).revoke(data.access_token).catch(()=>{})
    throw Error('Email mismatch. Request a new link for your address.')
   }
   if(payload.type==='recovery')return await recoveryScreen({kind:'recovery',token:data.access_token})
   return await confirmIdentity(data)
  }catch(err){status.textContent=err.message}
  finally{form.querySelectorAll('button,input').forEach(el=>el.disabled=false)}
 }
}
