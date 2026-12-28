import test from 'node:test'
import assert from 'node:assert/strict'
import {calendarBudget,dailyBudget,crossAreaQueue,makeExecutionNote,parseExecutionNote,alertCandidates,reminderSchedule,calendarAlarmPreview,reminderCalendar} from '../public/execution-model.js'
import {makeResearchNote} from '../public/research-model.js'
import {makeAcademicCareerNote} from '../public/academic-career-model.js'
import {integrationNote} from '../public/integration-model.js'
import {alertDueRules} from '../public/execution.js'
const id=n=>`aa123456-0000-4000-8000-${String(n).padStart(12,'0')}`
const day='2027-01-03'
const task={type:'Task',id:id(1),title:'Reviewed work',status:'To do'}
test('optional snapshot planning unions timed local/imported overlaps and labels coverage',()=>{
 const event={type:'Event',title:'Local',id:id(2),date:day,time:'09:00',end:'10:00'}
 const occurrences=[{uid:'one',title:'Overlap',allDay:false,start:day+'T09:30:00Z',end:day+'T10:30:00Z'},{uid:'two',title:'All day information',allDay:true,start:day,end:'2027-01-04'},{uid:'three',title:'Multi-day',allDay:false,start:'2027-01-02T23:30:00Z',end:day+'T00:30:00Z'}]
 const data={timezone:'UTC',start:day,end:day,occurrences,definitionCount:3,skipped:0,duplicates:0,warnings:[]}
 const snapshot=integrationNote('calendar','Synthetic source',data,day+'T08:00:00Z',{id:id(3)})
 const rows=[event,snapshot]
 assert.equal(calendarBudget(rows,day).minutes,60)
 const b=calendarBudget(rows,day,{includeSnapshots:true,timezone:'UTC'})
 assert.deepEqual(b,{minutes:120,localMinutes:60,addedSnapshotMinutes:60,snapshotCount:1,oldestSnapshot:day+'T08:00:00Z'})
 assert.equal(dailyBudget(rows,day,{includeSnapshots:true,timezone:'UTC'}).meetings,120)
 assert.equal(calendarBudget(rows,'2027-01-05',{includeSnapshots:true,timezone:'UTC'}).snapshotCount,0)
})
test('cross-area commitment list links structured work without duplicating task records',()=>{
 const course={type:'Course',id:id(4),title:'Example course',credits:3,scale:4}
 const research=makeResearchNote({kind:'Research task',title:'Evidence review',fields:{status:'To do',priority:'High',stage:'Literature review',dueDate:day},linkedIds:[]},id(5),[])
 const blocked=makeResearchNote({kind:'Research task',title:'Blocked experiment',fields:{status:'Blocked',priority:'High',stage:'Experiments',blocker:'Waiting for data'},linkedIds:[]},id(6),[])
 const study=makeAcademicCareerNote({kind:'Study plan',title:'Exercise revision',fields:{status:'Planned',topic:'Exercise',priority:'Medium',studyDate:day,plannedMinutes:45},linkedIds:[course.id]},id(7),[course])
 const rows=[course,research,blocked,study,task]
 const ranked=crossAreaQueue(rows,day);assert.equal(ranked.ready.length,2);assert.equal(ranked.ready[0].row.id,research.id);assert.equal(ranked.ready[1].planned,45);assert.equal(ranked.blocked[0].row.id,blocked.id)
 const plan=makeExecutionNote({kind:'Plan',title:'Linked study',fields:{day,planned:45,state:'Planned'},linkedIds:[study.id]},id(8),rows)
 assert.equal(parseExecutionNote(plan,[...rows,plan]).kind,'Plan')
 assert.equal(dailyBudget([...rows,plan],day).planned,45)
 assert.throws(()=>makeExecutionNote({kind:'Plan',title:'Bad target',fields:{day,planned:15,state:'Planned'},linkedIds:[id(9)]},id(10),[...rows,{type:'Note',id:id(9),title:'Plain note'}]),/incompatible/)
})
test('active-tab reminder claim suppresses duplicate attempts without acknowledging a rule',async()=>{
 const reminder=makeExecutionNote({kind:'Reminder',title:'Private reminder name',fields:{day,time:'00:00',enabled:'Yes',repeat:'Daily'},linkedIds:[task.id]},id(11),[task])
 const state={rows:[task,reminder],today:day,settings:{timezone:'UTC',options:{alerts:true}},async commitMixed(writes){this.rows=[task,...writes];return writes},go(){}}
 const savedDoc=Object.getOwnPropertyDescriptor(globalThis,'document'),savedNotification=Object.getOwnPropertyDescriptor(globalThis,'Notification');let sent=0
 Object.defineProperty(globalThis,'document',{configurable:true,value:{hidden:false,querySelector:()=>null}})
 class FakeNotification{static permission='granted';constructor(title,opts){assert.equal(title,'LifeOS');assert.doesNotMatch(opts.body,/Private reminder name/);assert.ok(reminderSchedule(state.rows,day,1)[0].alertClaimed);sent++}}
 Object.defineProperty(globalThis,'Notification',{configurable:true,value:FakeNotification})
 try{assert.equal(await alertDueRules(state),true);assert.equal(sent,1);assert.equal(await alertDueRules(state),false);assert.equal(sent,1);assert.equal(reminderSchedule(state.rows,day,1)[0].acknowledged,false);assert.equal(alertCandidates(state.rows,{day,time:'23:59'}).length,0)}finally{for(const [name,descriptor] of [['document',savedDoc],['Notification',savedNotification]])if(descriptor)Object.defineProperty(globalThis,name,descriptor);else delete globalThis[name]}
})

test('calendar alarm export omits quiet hours and acknowledged occurrences explicitly',()=>{
 const make=(n,time,ack=false)=>makeExecutionNote({kind:'Reminder',title:'Private',fields:{day,time,enabled:'Yes',repeat:'Never',...(ack?{acknowledgedOn:day,acknowledgedTime:time}:{})},linkedIds:[task.id]},id(n),[task])
 const rows=[task,make(20,'06:00'),make(21,'09:00'),make(22,'10:00',true)],options={quietStart:'21:00',quietEnd:'07:00'}
 const result=calendarAlarmPreview(rows,day,1,options);assert.deepEqual([result.included.length,result.omittedQuiet.length,result.omittedAcknowledged.length],[1,1,1]);const ics=reminderCalendar(rows,day,'UTC',1,new Date(day+'T00:00:00Z'),options);assert.equal((ics.match(/BEGIN:VALARM/g)||[]).length,1);assert.doesNotMatch(ics,/060000|100000/)
})
