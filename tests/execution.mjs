import test from 'node:test'
import assert from 'node:assert/strict'
import {makeExecutionNote,parseExecutionNote,isExecutionNote,rankTasks,dailyBudget,weeklyBudget,completionHistory,completionNoteForTask,reminderSchedule,dueReminders,reminderCalendar} from '../public/execution-model.js'
import {executionPanel} from '../public/execution.js'
const day='2027-01-01',id=n=>`11111111-1111-4111-8111-${String(n).padStart(12,'0')}`
const task={type:'Task',id:id(1),title:'Task',status:'To do',priority:'High',date:day,repeat:'Never'}
const note=(n,kind,fields,linkedIds=[],rows)=>makeExecutionNote({kind,title:kind,fields,linkedIds},id(n),rows)
test('strict captures and reserved notes reject malformed or unlinked conversion',()=>{
 const inbox=note(2,'Inbox',{createdOn:day,state:'Unprocessed',body:'Example'},[],[task]);assert.equal(parseExecutionNote(inbox,[task,inbox]).fields.body,'Example')
 assert.throws(()=>note(2,'Inbox',{createdOn:day,state:'Converted'},[],[task]),/destination/)
 assert.throws(()=>note(2,'Inbox',{createdOn:day,state:'Converted'},[id(99)],[task]),/linked record/)
 const converted=note(2,'Inbox',{createdOn:day,state:'Converted'},[task.id],[task]);assert.equal(parseExecutionNote(converted,[task,converted]).linkedIds[0],task.id)
 assert.ok(isExecutionNote({...inbox,folder:'Tampered'}));assert.equal(parseExecutionNote({...inbox,folder:'Tampered'}),null)
 assert.throws(()=>note(3,'Capacity',{day:'2027-02-31',minutes:60}),/Day/)
 assert.throws(()=>note(3,'Capacity',{day,minutes:-1}),/minutes/)
})
test('priority reasons and blocked dependency are explicit',()=>{
 const rows=[task,{...task,id:id(2),title:'Blocked',dependencyId:id(9)},{...task,id:id(3),title:'Later',priority:'Low',date:'2027-01-07'},{...task,id:id(4),title:'Done',status:'Done'}]
 const rank=rankTasks(rows,day);assert.equal(rank.ready[0].task.id,task.id);assert.match(rank.ready[0].reason,/Due today/);assert.equal(rank.blocked[0].blocker,'Missing dependency');assert.equal(rank.ready.length,2)
})
test('day and week budgets count overlapping events once and distinguish unknown actual',()=>{
 const cap=note(2,'Capacity',{day,minutes:180}),plan=note(3,'Plan',{day,planned:60,state:'Planned'},[task.id]);const e1={id:id(4),type:'Event',title:'Meeting',date:day,time:'09:00',end:'10:00'},e2={...e1,id:id(5),time:'09:30',end:'10:30'}
 const rows=[task,cap,plan,e1,e2],b=dailyBudget(rows,day);assert.equal(b.meetings,90);assert.equal(b.remaining,30);assert.equal(b.recordedCount,0);assert.equal(weeklyBudget(rows,day)[1].capacity,null)
 assert.throws(()=>note(6,'Plan',{day,planned:30,state:'Planned'},[task.id],rows),/already has/)
 assert.throws(()=>note(6,'Capacity',{day,minutes:40},[],rows),/already exists/)
})
test('completion history distinguishes task transitions, actual time and recurring dates',()=>{
 const timestamp='2027-01-01T10:20:00.000Z',log={...completionNoteForTask(task,{...task,status:'Done'},day,timestamp),id:id(2)}
 const plan=note(3,'Plan',{day,planned:30,state:'Completed',completedOn:day,actual:0},[task.id]);const repeat={...task,id:id(4),repeat:'Daily',completions:[day]}
 const h=completionHistory([task,log,plan,repeat],day,day);assert.equal(h.completed[0].fields.actual,0);assert.equal(h.transitions[0].fields.timestamp,timestamp);assert.equal(h.recurring.length,1)
 assert.equal(completionNoteForTask(task,task,day),null);assert.equal(completionNoteForTask(repeat,{...repeat,status:'Done'},day),null)
 assert.throws(()=>note(5,'Plan',{day,planned:30,state:'Completed'},[task.id]),/completion date/)
})
test('reminder schedule repeats, suppresses quiet hours and deduplicates receipts',()=>{
 const rule=note(2,'Reminder',{day,time:'09:00',repeat:'Daily',until:'2027-01-03',enabled:'Yes'},[task.id]),rows=[task,rule]
 const s=reminderSchedule(rows,day,7);assert.equal(s.length,3);assert.equal(s[0].acknowledged,false)
 assert.equal(dueReminders(rows,{day,time:'09:30',quietStart:'23:00',quietEnd:'10:00'}).length,0)
 assert.equal(dueReminders(rows,{day,time:'10:30',quietStart:'23:00',quietEnd:'10:00'}).length,1)
 assert.equal(dueReminders(rows,{day,time:'10:30',delivered:[s[0].key]}).length,0)
 const ack=note(2,'Reminder',{day,time:'09:00',repeat:'Daily',enabled:'Yes',acknowledgedOn:day,acknowledgedTime:'09:00'},[task.id]);assert.equal(dueReminders([task,ack],{day,time:'10:30'}).length,0)
 const calendar=reminderCalendar(rows,day,'Asia/Dhaka',7,new Date(day));assert.match(calendar,/BEGIN:VALARM/);assert.match(calendar,/SUMMARY:LifeOS reminder/);assert.doesNotMatch(calendar,/SUMMARY:Task/);assert.equal((calendar.match(/BEGIN:VEVENT/g)||[]).length,3)
})
test('execution UI renders every area with honest empty states',()=>{
 const buttons=new Map(),ctx={rows:[],today:day,settings:{timezone:'UTC'},esc:v=>String(v??''),button:(title,fn)=>{buttons.set(title,fn);return `<button>${title}</button>`},refresh(){},edit(){}}
 assert.match(executionPanel(ctx),/Personal Execution Engine/)
 for(const title of ['Today','Week','Completion history','Weekly review','Reminder rules','Inbox']){buttons.get(title)();const html=executionPanel(ctx);assert.match(html,new RegExp(title));assert.doesNotMatch(html,/undefined|NaN/)}
})
