const url='https://ibawjrogfthcicarfoau.supabase.co'
// Public browser identifier. The database enforces ownership on every request.
const apikey='sb_publishable_OKuzkw5r0nkc7PFdVDFb3g_ZmUX-5U1'
const key='lifeos.session'
let session=JSON.parse(sessionStorage.getItem(key)||'null')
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
 const result=body?JSON.parse(body):null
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
async function rest(query,method,data){
 return request('/rest/v1/items?'+query,method,data,await access())
}
export async function list(){
 if(!cloud)throw Error('Sign in first.')
 const result=[]
 for(;;){
   const batch=await rest('select=id,data,revision&order=updated_at.desc,id&limit=100&offset='+result.length)
   for(const row of batch){
     versions.set(row.id,row.revision)
     result.push(row.data)
   }
   if(batch.length<100)return result
 }
}
async function write(id,method,data){
 const filter=method==='POST'?'':'&id=eq.'+encodeURIComponent(id)+'&revision=eq.'+versions.get(id)
 const rows=await rest('select=id,revision'+filter,method,data)
 if(!rows.length)throw Error('This item changed elsewhere. Reload before editing.')
 versions.set(id,rows[0].revision)
}
export const put=row=>versions.has(row.id)
 ?write(row.id,'PATCH',{data:row}):write(row.id,'POST',{data:row,id:row.id,kind:row.type})
export const drop=id=>write(id,'DELETE')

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
 return request('/rest/v1/access_requests?select='+columns+'&order=requested_at.desc','GET',undefined,await access())
}
export async function decide(row,status){
 const filter='&user_id=eq.'+encodeURIComponent(row.user_id)+'&status=eq.'+encodeURIComponent(row.status)
 const changed=await request('/rest/v1/access_requests?select=user_id,status'+filter,'PATCH',{status},await access())
 if(changed.length!==1)throw Error('No update was made. Refresh the list and check your permissions.')
}
