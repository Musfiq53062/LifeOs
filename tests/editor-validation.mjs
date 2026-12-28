import {test} from 'node:test'
import assert from 'node:assert/strict'
import {assertWorkspaceInput} from '../public/input-validation.js'
const base={id:'00000000-0000-4000-8000-000000000001',title:'Synthetic test',type:'Task'}
test('ordinary editor rejects invalid date, self link, negative minutes and embedded URL credentials',()=>{
 for(const value of [{...base,date:'2026-02-31'},{...base,dependencyId:base.id},{...base,minutes:-1},{...base,type:'Project',repository:'https://example.com/?token=secret'}])
  assert.throws(()=>assertWorkspaceInput(value))
 assert.equal(assertWorkspaceInput({...base,date:'2028-02-29',minutes:'0'}).date,'2028-02-29')
})
test('event, course, application and file constraints checked before saving',()=>{
 assert.throws(()=>assertWorkspaceInput({...base,type:'Event',date:'2026-12-29',time:'24:00',end:'25:00'}))
 assert.throws(()=>assertWorkspaceInput({...base,type:'Course',credits:3,scale:4,points:5}))
 assert.throws(()=>assertWorkspaceInput({...base,type:'Application',organization:''}))
 assert.throws(()=>assertWorkspaceInput({...base,type:'Document',attachment:{name:'bad.txt',data:'data:text/plain;base64,A',size:1}}))
 assert.doesNotThrow(()=>assertWorkspaceInput({...base,type:'Event',date:'2026-12-29',time:'09:00',end:'10:00'}))
})
