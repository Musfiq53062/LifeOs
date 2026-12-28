import {test} from 'node:test'
import assert from 'node:assert/strict'
import {assertImportedRecord,assertImportReferences,validDate,validTime,safeURL,validFileVersion} from '../public/validation.js'
import {profilePlan} from '../public/profile-import.js'
import {preview} from '../public/knowledge.js'

const id=n=>'abcdef00-0000-4000-8000-'+String(n).padStart(12,'0')
const row=(type,n,more={})=>({id:id(n),type,title:'Example '+n,...more})
const pack=records=>({format:'lifeos-profile-1',records})
const txt=(data,size)=>({name:'test.txt',date:'2026-02-28',size,data:'data:text/plain;base64,'+data})

test('calendar dates round-trip; leap day and exact time boundaries are checked',()=>{
 for(const date of ['2026-02-29','2026-02-30','2026-04-31','2026-13-01','0000-01-01','2026-2-01',null])assert.equal(validDate(date),false)
 assert.equal(validDate('2024-02-29'),true)
 for(const time of ['24:00','12:60','99:99','9:00','01:00:00'])assert.equal(validTime(time),false)
 assert.equal(validTime('23:59'),true)
 for(const more of [{date:'2026-02-30'},{time:'24:00'},{end:'01:00'},{until:'2025-01-01'}]){
  assert.throws(()=>profilePlan(pack([row('Event',1,{date:'2026-02-28',time:'09:00',end:'11:00',...more})]),[]),/Invalid|valid/)
 }
})
test('record validation rejects unsupported and malformed field types without coercion',()=>{
 for(const more of [{password:'synthetic'},{title:' '.repeat(5)},{notes:5},{date:['2026-01-01']},{minutes:'5e2'},{priority:'Critical'},{projectId:42}]){
  assert.throws(()=>profilePlan(pack([row('Task',1,more)]),[]),/Invalid|Unsupported/)
 }
 assert.throws(()=>profilePlan({...pack([row('Task',1)]),token:'synthetic'},[]),/Choose/)
 assert.throws(()=>profilePlan({...pack([row('Task',1)]),exportedAt:'2026-02-30'},[]),/Choose/)
 assert.doesNotThrow(()=>profilePlan({...pack([row('Task',1)]),exportedAt:'2026-02-28'},[]))
 assert.doesNotThrow(()=>assertImportedRecord(row('Task',1,{title:'a'.repeat(500)})))
 assert.throws(()=>assertImportedRecord(row('Preferences',1,{options:{password:'synthetic'}})),/Invalid/)
 assert.doesNotThrow(()=>assertImportedRecord(row('Task',1,{minutes:'15',status:'To do'})))
 assert.throws(()=>assertImportReferences([row('Task',1,{projectId:id(2)}),row('Task',2)],[]),/Invalid/)
 assert.throws(()=>assertImportReferences([row('Note',1,{linkedIds:[id(1)]})]),/self-link/)
})
test('public links reject unsafe protocols, credentials, private or literal endpoints and obvious secrets',()=>{
 for(const value of ['javascript:alert(1)','https://user:pass@example.org/a','https://127.1/foo','http://[::1]/','http://my.local/a','https://example.org?access_token=synthetic','https://example.org#x=1&api_key=synthetic','https://example.org/\nmalformed','https://example.org\\evil'])assert.equal(safeURL(value),false,value)
 for(const value of ['https://github.com/example/repo','https://example.org/Paper?id=123','http://example.org/resource'])assert.equal(safeURL(value),true)
})
test('document validation enforces canonical base64, exact bytes, valid date, MIME and file signature',()=>{
 assert.equal(validFileVersion(txt('YQ==',1)),true)
 for(const v of [txt('YR==',1),txt('YQ=',1),txt('YQ==',2),txt('YQ==','1'),txt('/w==',1),txt('AA==',1),{...txt('YQ==',1),name:'../test.txt'},{...txt('YQ==',1),date:'2026-02-30'},{...txt('YQ==',1),size:undefined},{...txt('YQ==',1),name:'test.png',data:'data:image/png;base64,YQ=='}])assert.equal(validFileVersion(v),false)
 assert.equal(preview(null,String),'Preview unavailable')
})
test('profile matching rejects direct ID versus natural match conflicts and many-to-one aliases',()=>{
 const first=row('Project',1,{repository:'https://github.com/example/one'})
 const collision=row('Project',2,{title:first.title})
 assert.throws(()=>profilePlan(pack([first]),[first,collision]),/Multiple/)
 const alternatives=[row('Project',3,{title:first.title}),row('Project',4,{repository:first.repository})]
 assert.throws(()=>profilePlan(pack(alternatives),[first]),/Multiple/)
 assert.throws(()=>profilePlan(pack([first,{...row('Project',2),id:first.id.toUpperCase()}]),[]),/Duplicate/)
})
test('profile canonicalizes UUID references without changing already saved records',()=>{
 const project=row('Project',1,{repository:'https://github.com/Example/Repo'})
 const existing=[row('Project',9,{repository:'https://github.com/example/repo/',notes:'preserve'})]
 const imported=profilePlan(pack([project,row('Task',2,{projectId:project.id.toUpperCase()})]),existing)
 assert.equal(imported.count,1)
 assert.equal(imported.added[0].projectId,id(9))
 assert.equal(existing[0].notes,'preserve')
})
