import {test} from 'node:test'
import assert from 'node:assert/strict'
import {isAdminMember,visitorView} from '../public/visitor.js'
test('only verified approved administrators are admitted by the client gate',()=>{
 assert.equal(isAdminMember({is_admin:true,verified:true,status:'approved'}),true)
 for(const candidate of [null,{is_admin:false,verified:true,status:'approved'},{is_admin:true,verified:false,status:'approved'},{is_admin:true,verified:true,status:'revoked'},{is_admin:'true',verified:true,status:'approved'}]) assert.equal(isAdminMember(candidate),false)
})
test('visitor landing renders static product overview, not workspace records or edit controls',()=>{
 let clicked=false
 const app={innerHTML:''},button={}
 globalThis.document={title:'',querySelector:s=>s==='#app'?app:button}
 visitorView(()=>{clicked=true},true)
 assert.match(app.innerHTML,/Public view · Read only/)
 assert.match(app.innerHTML,/does not have administrator access/)
 assert.doesNotMatch(app.innerHTML,/data-save|Create account|Request access|<input|<textarea/)
 button.onclick()
 assert.equal(clicked,true)
})
