import {encode,decode} from './records.js'
import {authMessage,emailVerification,readAuthRedirect,passwordError,recoveryClient} from './recovery.js'
const url='https://ibawjrogfthcicarfoau.supabase.co'
// Public browser identifier. The database enforces ownership on every request.
const apikey='sb_publishable_OKuzkw5r0nkc7PFdVDFb3g_ZmUX-5U1'
const key='lifeos.session'
let session=null
try{
 const saved=JSON.parse(sessionStorage.getItem(key)||'null')
 if(saved && typeof saved.access_token==='string' && typeof saved.refresh_token==='string' && typeof saved.id==='string' && typeof saved.email==='string' && Number.isFinite(saved.expires))session=saved
 else if(saved!==null)sessionStorage.removeItem(key)
}catch{
 session=null
}
const versions=new Map()
export const cloud=Boolean(session)

function keep(value){
 session=value && {access_token:value.access_token,refresh_token:value.refresh_token,
   expires:Date.now()+value.expires_in*1000,email:value.user.email,id:value.user.id}
 if(session)sessionStorage.setItem(key,JSON.stringify(session))
 else sessionStorage.removeItem(key)
}
async function request(path,method='GET',data,token){
 const headers={apikey,'Content-Type':'application/json'}
 if(token)headers.Authorization='Bearer '+token
 if(path.startsWith('/rest')&&method!=='GET')headers.Prefer='return=representation'
 const res=await fetch(url+path,{method,headers,cache:"no-store",body:JSON.stringify(data)})
 const body=await res.text()
 let result=null
 if(body){
   try{result=JSON.parse(body)}
   catch{throw Error('Unexpected server response. Please try again.')}
 }
 if(!res.ok)throw Error((path.startsWith('/auth/')&&authMessage(result?.error_code,res.status))||result?.msg||result?.error_description||result?.message||'Request failed. Check your connection.')
 return result
}
let refreshing
async function access(){
 if(!session)throw Error('Session closed.')
 if(session.expires<Date.now()+60000){
   refreshing??=request('/auth/v1/token?grant_type=refresh_token','POST',{refresh_token:session.refresh_token}).then(keep).finally(()=>refreshing=null)
   await refreshing
 }
 return session.access_token
}
async function readPages(resource,query,limit=100){
 const result=[]
 for(;;){
   const path='/rest/v1/'+resource+'?'+query+'&limit='+limit+'&offset='+result.length
   const batch=await request(path,'GET',undefined,await access())
   result.push(...batch)
   if(batch.length<limit)return result
 }
}
export async function importOwnerRecords(){
 const count=await request('/rest/v1/rpc/import_owner_records','POST',{},await access())
 if(!Number.isInteger(count)||count<0)throw Error('Unable to confirm import.')
 return count
}
export async function list(){
 const rows=await readPages('workspace_feed','select=*&order=id.asc')
 return rows.map(r=>{
   versions.set(r.id,r.revision)
   return decode(r)
 })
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
 const rows=await readPages('document_versions','select=name,date:uploaded_on,size,data:content&document_id=eq.'+encodeURIComponent(id)+'&order=version_no.desc',5)
 if(!rows.length)throw Error('Document unavailable. Check access and reload.')
 return rows
}
async function persist(payload){
 const revision=await request('/rest/v1/rpc/save_workspace_record','POST',{payload},await access())
 if(!Number.isInteger(revision))throw Error('Missing record revision. Reload before retrying.')
 if(revision===0)versions.delete(payload.id)
 else versions.set(payload.id,revision)
}
export const put=row=>persist(encode(row,versions.get(row.id)))
export const drop=row=>persist({id:row.id,type:row.type,revision:versions.get(row.id),action:'delete'})

export async function account(mode="login",email=""){
 if(cloud){
   if(!confirm('Sign out of '+session.email+' and close your workspace?'))return
   try{await request('/auth/v1/logout?scope=local','POST',undefined,session.access_token)}
   catch{alert('Could not revoke the remote session. Removing the session from this tab.')}
   keep(null)
   location.reload()
   return
 }
 const registering=mode==="register"
 const modal=document.querySelector('#app')
 modal.innerHTML=`<form class="entry panel stack"><h1>LifeOS</h1><h2>${registering?'Create account':'Sign in'}</h2>
 <p>${registering?'Verify your email to request access. The designated owner receives admin access automatically.':'Sign in to open your private workspace.'}</p>
 <label>Email<input type="email" required name="email" autocomplete="username"></label>
 <label>Password<input type="password" name="password" required autocomplete="${registering?'new-password':'current-password'}" ${registering?'minlength="12"':''}></label>
 ${registering?'<small>Use at least 12 characters.</small>':''}
 <label class="row"><input type="checkbox" data-show>Show password</label>
 <div role="status"></div><button class="primary" type="submit">${registering?'Request access':'Sign in'}</button>
 <button type="button" data-mode>${registering?'Back to sign in':'Create account'}</button>
 ${registering?'':'<button type="button" data-reset>Forgot password?</button>'}
 <button type="button" data-confirm>Resend confirmation</button>
 <button type="button" data-link>Use an email link</button></form>`
 const form=modal.querySelector('form')
 form.elements.email.value=email
 form.querySelector('[data-show]').onchange=e=>form.elements.password.type=e.target.checked?'text':'password'
 form.querySelector('[data-mode]').onclick=()=>account(registering?'login':'register',form.elements.email.value)
 form.querySelector('[data-link]').onclick=()=>verifyEmailLink(form.elements.email.value)
 form.querySelector('[data-confirm]').onclick=async event=>{
  const input=form.elements.email
  if(!input.reportValidity())return
  const button=event.currentTarget,status=form.querySelector('[role=status]')
  button.disabled=true
  status.textContent='Requesting confirmation…'
  try{
   await request('/auth/v1/resend?redirect_to='+encodeURIComponent(location.origin),'POST',{type:'signup',email:input.value.trim()})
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
   if(signup&&fields.password.length<12)throw Error('Use at least 12 characters for a new password.')
   const data=await request('/auth/v1/'+(signup?'signup?redirect_to='+encodeURIComponent(location.origin):'token?grant_type=password'),'POST',fields)
   if(!data.access_token){
    form.elements.password.value=''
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
   await recoveryClient(request,location.origin).send(form.elements.email.value.trim())
   status.textContent='If an account exists, check your inbox. If links open localhost, copy the newest unopened link and select Use an email link here.'
  }catch(err){
   status.textContent=err.message.startsWith('Too many')?err.message:'Unable to send the recovery email. Please try again later.'
  }finally{submit.disabled=false}
 }
}

export async function handleAuthRedirect(){
 const redirect=readAuthRedirect(location.hash)
 if(!redirect)return false
 // Remove credentials before rendering or awaiting any network requests.
 history.replaceState(null,'',location.pathname+location.search)
 if(redirect.kind==='confirmation'){
  if(cloud)return false
  await account()
  document.querySelector('#app [role=status]').textContent='Confirmation link opened. Sign in with your LifeOS password.'
  return true
 }
 return recoveryScreen(redirect)
}
async function recoveryScreen(redirect){
 // A recovery email may belong to a different account than the previous
 // workspace. Do not load the previous workspace or persist recovery tokens.
 keep(null)
 const app=document.querySelector('#app')
 const client=recoveryClient(request,location.origin)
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
 form.querySelector('[data-email]').textContent='Resetting password for '+user.email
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
    if(data?.access_token)await recoveryClient(request,location.origin).revoke(data.access_token).catch(()=>{})
    throw Error('Email mismatch. Request a new link for your address.')
   }
   if(payload.type==='recovery')return await recoveryScreen({kind:'recovery',token:data.access_token})
   await recoveryClient(request,location.origin).revoke(data.access_token).catch(()=>{})
   await account('login',address)
   app.querySelector('[role=status]').textContent='Email verified. Sign in to continue.'
  }catch(err){status.textContent=err.message}
  finally{form.querySelectorAll('button,input').forEach(el=>el.disabled=false)}
 }
}
