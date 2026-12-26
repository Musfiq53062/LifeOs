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

// Only accept unopened links issued by this project's verification endpoint.
// Never follow an embedded redirect or accept a browser session fragment.
export function emailVerification(raw,origin){
 let link
 try{link=new URL(raw.trim())}catch{return null}
 if(link.origin!==origin||link.protocol!=='https:'||link.username||link.password||
    link.pathname!=='/auth/v1/verify'||link.hash)return null
 const p=link.searchParams
 if(p.getAll('type').length!==1||p.getAll('token').length!==1)return null
 const type=p.get('type'),token_hash=p.get('token')
 if(!['signup','recovery','magiclink'].includes(type)||!/^[-_a-zA-Z0-9]{24,256}$/.test(token_hash))return null
 return {type,token_hash}
}

export function authMessage(code,status){
 if(status===429)return 'Too many requests. Wait a few minutes before trying again.'
 if(code==='invalid_credentials')return 'Check your email and LifeOS password. If you already registered, use Forgot password? to set a new password.'
 if(code==='email_not_confirmed')return 'Confirm your email first. You can resend the confirmation below.'
 if(code==='user_already_exists'||code==='email_exists')return 'Try signing in or resetting your password.'
 if(code==='otp_expired')return 'This link has expired or was already used. Request a fresh email.'
 if(status>=500)return 'The authentication service could not complete this request. Please try again later.'
 return ''
}
