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
