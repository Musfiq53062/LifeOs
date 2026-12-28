import test from 'node:test'
import assert from 'node:assert/strict'
import {assertStructuredNote,structuredKind} from '../public/structured-notes.js'
import {makeExecutionNote,completionNoteForTask} from '../public/execution-model.js'
import {makeAcademicCareerNote} from '../public/academic-career-model.js'
import {integrationNote} from '../public/integration-model.js'
import {makeResearchNote} from '../public/research-model.js'
import {assertWorkspaceInput} from '../public/input-validation.js'
import {restorePlan} from '../public/backup.js'
const id=n=>`12345678-0000-4000-8000-${String(n).padStart(12,'0')}`
test('all reserved private formats survive backup and reject malformed marker imposters',()=>{
 const task={type:'Task',id:id(1),title:'Synthetic task',status:'Done'}
 const records=[task,{...completionNoteForTask({...task,status:'To do'},task,'2026-01-03','2026-01-03T10:00:00Z'),id:id(2)},makeAcademicCareerNote({kind:'Transcript',title:'Synthetic CGPA',fields:{institution:'Example institution',program:'Example program',cgpa:3.8,scale:4,asOf:'2026-01-03',verification:'Owner confirmed',confirmedOn:'2026-01-03'},linkedIds:[]},id(3)),integrationNote('calendar','Synthetic empty calendar',{start:'2026-01-01',end:'2026-01-07',timezone:'UTC',occurrences:[],definitionCount:0,skipped:0,duplicates:0,warnings:[]},'2026-01-01T00:00:00Z',{id:id(4)}),makeResearchNote({kind:'Research task',title:'Synthetic plan',fields:{status:'To do',priority:'Medium',stage:'Proposal'},linkedIds:[]},id(5))]
 for(const row of records){assertWorkspaceInput(row);assertStructuredNote(row,records)}
 assert.deepEqual(records.slice(1).map(structuredKind),['execution','academic/career','integration','research'])
 assert.equal(restorePlan({format:'lifeos-1',records},[]).count,5)
 for(const row of records.slice(1)){
  assert.throws(()=>assertWorkspaceInput({...row,notes:'plain text'}),/Invalid/)
  assert.throws(()=>restorePlan({format:'lifeos-1',records:[{...row,folder:'ordinary'}]},records),/Invalid/)
 }
 assert.throws(()=>assertStructuredNote({...records[1],tags:'rmc:v1'}),/Conflicting/)
})
