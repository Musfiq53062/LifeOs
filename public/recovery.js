// Supabase implicit-flow redirects return credentials in the URL fragment.
// Read them once, and let the caller remove them from browser history immediately.
export function readAuthRedirect(hash){
 const params=new URLSearchParams(hash.replace(/^#/,''))
 const sensitive=['access_token','refresh_token','error','error_code','error_description','token_type'].some(key=>params.has(key))
 if(!sensitive&&params.get('type')!=='recovery')return null
 if(params.get('type')==='recovery'&&!params.has('error')&&!params.has('error_code')){
  const token=params.get('access_token')
  if(token)return {kind:'recovery',token}
 }
 if(params.has('error')||params.has('error_code')||params.get('type')==='recovery')return {kind:'invalid'}
 return {kind:'confirmation'}
}

export function passwordError(password,repeat){
 if(password.length<12)return 'Use at least 12 characters for a new password.'
 if(password!==repeat)return 'Passwords do not match.'
 return ''
}

// The recovery bearer token is passed explicitly. Never read the workspace
// session token: the recovery email could belong to a different account.
export function recoveryClient(request,origin){
 return {
  send:email=>request('/auth/v1/recover?redirect_to='+encodeURIComponent(origin),'POST',{email}),
  identity:token=>request('/auth/v1/user','GET',undefined,token),
  update:(token,password)=>request('/auth/v1/user','PUT',{password},token),
  revoke:token=>request('/auth/v1/logout?scope=local','POST',undefined,token)
 }
}
