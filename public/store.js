import * as local from './local.js'
const url='https://ibawjrogfthcicarfoau.supabase.co'
// Public browser identifier. The database enforces ownership on every request.
const apikey='sb_publishable_OKuzkw5r0nkc7PFdVDFb3g_ZmUX-5U1'
const key='lifeos.session'
let session=JSON.parse(sessionStorage.getItem(key)||'null')
const versions=new Map()
export const cloud=Boolean(session)

function keep(value){
 session=value && {access_token:value.access_token,refresh_token:value.refresh_token,
   expires:Date.now()+value.expires_in*1000,email:value.user.email}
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
 if(!cloud)return local.list()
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
export const put=row=>!cloud?local.put(row):versions.has(row.id)
 ?write(row.id,'PATCH',{data:row}):write(row.id,'POST',{data:row,id:row.id,kind:row.type})
export const drop=id=>cloud?write(id,'DELETE'):local.drop(id)

export async function account(){
 if(cloud){
   if(!confirm('Sign out of '+session.email+' and return to this browser’s separate local workspace?'))return
   try{await request('/auth/v1/logout?scope=local','POST',undefined,session.access_token)}
   catch{alert('Could not revoke the remote session. Removing the session from this tab.')}
   keep(null)
   location.reload()
   return
 }
 const modal=document.querySelector('#modal')
 modal.innerHTML=`<form class="stack"><h2>Cloud workspace</h2>
 <p>Sign in to load your separate Supabase records. Local records stay on this device. This tab keeps your session until sign-out or tab closure.</p>
 <label>Email<input type="email" required name="email" autocomplete="username"></label>
 <label>Password<input type="password" name="password" required autocomplete="current-password"></label>
 <div role="status"></div><div class="row"><button class="primary" value="login">Sign in</button><button value="register">Create account</button><button type="button">Cancel</button></div></form>`
 const form=modal.querySelector('form')
 form.querySelector('[type=button]').onclick=()=>modal.close()
 form.onsubmit=async e=>{
  e.preventDefault()
  const signup=e.submitter.value==='register'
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
 modal.showModal()
}
