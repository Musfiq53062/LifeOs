import {test} from 'node:test'
import assert from 'node:assert/strict'
import {encode,decode} from '../public/records.js'

test('records retain form dates and relationships across the database mapping',()=>{
 for(const type of ['Task','Event','Project','Assessment','Paper','Experiment','Application','Document','Note','Transaction','Budget','SavingsGoal']){
   const input={type,id:'one',title:'Example',date:'2026-12-19',projectId:'two'}
   const payload=encode(input,7)
   assert.equal(payload.revision,7)
   assert.equal(payload.fields.project_id,'two')
   const result=decode({id:input.id,title:input.title,record_type:type,fields:payload.fields})
   assert.equal(result.date,input.date)
   assert.equal(result.projectId,input.projectId)
 }
})
test('clock values, zero grades and money survive conversion',()=>{
 const event=decode({record_type:'Event',fields:{start_time:'09:00:00',end_time:'10:15:00'}})
 assert.equal(event.time,'09:00')
 assert.equal(event.end,'10:15')
 assert.equal(encode({type:'Course',points:0}).fields.points,0)
 const amount='9999999999999999.99'
 assert.equal(decode({record_type:'Transaction',fields:{amount}}).amount,amount)
 assert.equal(decode({record_type:'Transaction',fields:{amount:'10.2000'}}).amount,'10.2')
})
test('attachments travel only on upload and links stay separate',()=>{
 const payload=encode({type:'Document',versions:[{data:'old'}],attachment:{data:'new'},linkedIds:['target']})
 assert.deepEqual(payload.fields,{})
 assert.deepEqual(payload.links,['target'])
 assert.equal(payload.attachment.data,'new')
 assert.ok(!JSON.stringify(payload).includes('old'))
})
test('nullable database values stay absent from forms',()=>{
 const r=decode({record_type:'Course',fields:{points:null,credits:3}})
 assert.equal(r.points,undefined)
 assert.equal(r.credits,3)
})

