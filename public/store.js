import {encode,decode} from './records.js'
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
 sessionStorage.removeItem(key)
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
 const res=await fetch(url+path,{method,headers,body:JSON.stringify(data)})
 const body=await res.text()
 let result=null
 if(body){
   try{result=JSON.parse(body)}
   catch{throw Error('Unexpected server response. Please try again.')}
 }
 if(!res.ok)throw Error(result?.msg||result?.error_description||result?.message||'Request failed. Check your connection.')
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
export async function list(){
 const rows=await readPages('workspace_feed','select=*&order=id.asc')
 return rows.map(r=>{
   versions.set(r.id,r.revision)
   return decode(r)
 })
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

export async function account(){
 if(cloud){
   if(!confirm('Sign out of '+session.email+' and close your workspace?'))return
   try{await request('/auth/v1/logout?scope=local','POST',undefined,session.access_token)}
   catch{alert('Could not revoke the remote session. Removing the session from this tab.')}
   keep(null)
   location.reload()
   return
 }
 const modal=document.querySelector('#app')
 modal.innerHTML=`<form class="entry panel stack"><h1>LifeOS</h1><h2>Sign in</h2>
 <p>New here? Request access with your email and a password of at least 12 characters. Verify your email, then wait for admin approval.</p>
 <label>Email<input type="email" required name="email" autocomplete="username"></label>
 <label>Password<input type="password" name="password" required autocomplete="current-password"></label>
 <div role="status"></div><div class="row"><button class="primary" value="login">Sign in</button><button value="register">Request access</button></div></form>`
 const form=modal.querySelector('form')

 form.onsubmit=async e=>{
  e.preventDefault()
  const signup=e.submitter?.value==='register'
  const fields=Object.fromEntries(new FormData(form))
  const status=form.querySelector('[role=status]')
  status.textContent='Connecting…'
  form.querySelectorAll('button').forEach(b=>b.disabled=true)
  try{
   if(signup&&fields.password.length<12)throw Error('Use at least 12 characters for a new password.')
   const data=await request('/auth/v1/'+(signup?'signup?redirect_to='+encodeURIComponent(location.origin):'token?grant_type=password'),'POST',fields)
   if(!data.access_token){
    status.textContent='Check your inbox for a confirmation link, then return here to sign in.'
    return
   }
   keep(data)
   location.reload()
  }catch(err){status.textContent=err.message}
  finally{form.querySelectorAll('button').forEach(b=>b.disabled=false)}
 }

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
   if(password!==form.elements.repeat.value){
     status.textContent='Passwords do not match.'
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
