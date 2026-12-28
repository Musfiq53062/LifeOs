import {test} from 'node:test'
import assert from 'node:assert/strict'
import {focusSummary} from '../public/focus.js'
import {profilePlan} from '../public/profile-import.js'
const id=n=>`00000000-0000-4000-8000-${String(n).padStart(12,'0')}`
test('focus priorities respect completion, dependencies and application lifecycle',()=>{
 const rows=[
 {id:id(1),type:'Task',title:'Finished',status:'Done',date:'2026-12-28'},
 {id:id(2),type:'Task',title:'Prepare study notes',status:'To do',priority:'High',date:'2026-12-28',dependencyId:id(1),projectId:id(7)},
 {id:id(3),type:'Task',title:'Submit later',status:'To do',date:'2026-12-29',dependencyId:id(2),projectId:id(7)},
 {id:id(4),type:'Application',title:'Research intern',organization:'Example',status:'Applied',date:'2026-12-27',followup:'2026-12-30'},
 {id:id(5),type:'Application',title:'Old role',organization:'Example',status:'Rejected',followup:'2026-12-29'},
 {id:id(6),type:'Paper',title:'Paper draft',status:'Draft',date:'2027-01-04'},
 {id:id(7),type:'Project',title:'Research project',status:'Active'},
 {id:id(8),type:'Experiment',title:'Run baseline',results:'  '},
 {id:id(9),type:'Experiment',title:'Completed benchmark',results:'Verified result'},
 {id:id(10),type:'Assessment',title:'Final exam',status:'Upcoming',date:'2027-01-02'}
 ]
 const s=focusSummary(rows,'2026-12-29')
 assert.deepEqual(s.ready.map(x=>x.id),[id(2)])
 assert.deepEqual(s.blocked.map(x=>x.id),[id(3)])
 assert.equal(s.projects[0].next.id,id(2))
 assert.deepEqual(s.experiments.map(x=>x.id),[id(8),id(9)])
 assert.equal(s.lifecycle.get(id(9)),'Lifecycle not recorded')
 assert.deepEqual(s.applications.map(x=>x.id),[id(4)])
 assert.deepEqual(s.deadline.map(x=>x.record.id),[id(2),id(3),id(4),id(10),id(6)])
})
test('profile import preserves existing project, maps task links, and skips repeat import',()=>{
 const pack={format:'lifeos-profile-1',records:[
 {id:id(1),type:'Project',title:'Research workspace',repository:'https://github.com/example/repo',status:'Active',category:'Research'},
 {id:id(2),type:'Task',title:'Run pilot',projectId:id(1),status:'To do',priority:'High'},
 {id:id(3),type:'Note',title:'Research notes',linkedIds:[id(1),id(2)]}
 ]}
 const existing=[{id:id(9),type:'Project',title:'Custom name',repository:'https://github.com/example/repo/',notes:'keep this'}]
 const p=profilePlan(pack,existing)
 assert.equal(p.count,2)
 assert.equal(p.skipped.length,1)
 assert.equal(p.items.find(x=>x.id===id(2)).fields.project_id,id(9))
 assert.deepEqual(p.items.find(x=>x.id===id(3)&&x.links.length).links,[id(9),id(2)])
 assert.equal(existing[0].notes,'keep this')
 assert.equal(profilePlan(pack,[...existing,...p.added]).count,0)
})
test('profile import rejects secrets, ambiguous matches, duplicates, and missing references',()=>{
 const record={id:id(1),type:'Project',title:'Example',status:'Active'}
 const pack=records=>({format:'lifeos-profile-1',records})
 assert.throws(()=>profilePlan(pack([{...record,password:'synthetic'}]),[]),/Unsupported/)
 assert.throws(()=>profilePlan(pack([record,{...record,id:id(2)}]),[]),/Duplicate/)
 assert.throws(()=>profilePlan(pack([record]),[{...record,id:id(3)},{...record,id:id(4)}]),/Multiple/)
 assert.throws(()=>profilePlan(pack([{id:id(2),title:'Missing link',type:'Task',projectId:id(3)}]),[]),/missing|circular/i)
})
