import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readAuthRedirect,passwordError,recoveryClient} from '../public/recovery.js'

test('extract only a recovery access token, not session metadata or a refresh token',()=>{
 assert.deepEqual(readAuthRedirect('#access_token=recovery%2Btoken&refresh_token=private&type=recovery'),{kind:'recovery',token:'recovery+token'})
 assert.deepEqual(readAuthRedirect('#access_token=signup-token&type=signup'),{kind:'confirmation'})
 assert.equal(readAuthRedirect('#notes'),null)
})
test('malformed and expired recovery links never become authenticated recovery routes',()=>{
 for(const hash of ['#type=recovery&refresh_token=only','#type=recovery&error_code=otp_expired&access_token=unsafe','#error=access_denied&error_description=expired']){
  assert.deepEqual(readAuthRedirect(hash),{kind:'invalid'})
 }
 // A fragment with no credentials cannot initiate recovery.
 assert.deepEqual(readAuthRedirect('#type=recovery'),{kind:'invalid'})
})
test('new passwords must match and satisfy the minimum even without browser validation',()=>{
 assert.ok(passwordError('short','short'))
 assert.ok(passwordError('long-enough-secret','different-secret'))
 assert.equal(passwordError('long-enough-secret','long-enough-secret'),'')
})
test('recovery uses a dedicated bearer token instead of a prior signed-in session',async()=>{
 const calls=[]
 const client=recoveryClient(async(...args)=>{calls.push(args)},'https://lifeos.test')
 await client.send('example@example.test')
 await client.identity('recovery-token')
 await client.update('recovery-token','long-enough-secret')
 await client.revoke('recovery-token')
 assert.deepEqual(calls,[
  ['/auth/v1/recover?redirect_to=https%3A%2F%2Flifeos.test','POST',{email:'example@example.test'}],
  ['/auth/v1/user','GET',undefined,'recovery-token'],
  ['/auth/v1/user','PUT',{password:'long-enough-secret'},'recovery-token'],
  ['/auth/v1/logout?scope=local','POST',undefined,'recovery-token']
 ])
})

import {emailVerification,authMessage} from '../public/recovery.js'
const origin='https://project.example.test'
const hash='a'.repeat(64)
const link=origin+'/auth/v1/verify?token='+hash+'&type=recovery&redirect_to=http://localhost:3000'
test('verify only the original signup or reset code and ignore the redirect destination',()=>{
 for(const type of ['recovery','signup']){
  assert.deepEqual(emailVerification(link.replace('recovery',type),origin),{type,token_hash:hash})
 }
})
test('reject lookalikes, ambiguous links, fragments and unrelated operations',()=>{
 for(const raw of [link.replace(origin,origin+'.bad.test'),link.replace('https','http'),link+'#access_token=sample',link+'&type=signup',link+'&token=other',link.replace('recovery','invite'),link.replace(hash,''),'invalid',link.replace('verify','user')]){
  assert.equal(emailVerification(raw,origin),null)
 }
})
test('authentication errors distinguish recovery, throttling and verification',()=>{
 assert.match(authMessage('invalid_credentials',400),/Forgot password/)
 assert.match(authMessage('email_not_confirmed',400),/Confirm/)
 assert.match(authMessage('',429),/Wait/)
 assert.match(authMessage('unexpected_failure',500),/service/)
})
