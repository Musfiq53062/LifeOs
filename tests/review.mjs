import assert from 'node:assert/strict'
import {test} from 'node:test'
import {daySummary,suggestions,weekSummary,inventory,openDeadline,completedOn} from '../public/insights.js'
import {calendarFile,occurrences} from '../public/calendar-export.js'
import {safePreferences,widgets} from '../public/preferences.js'
import {restorePlan} from '../public/backup.js'
import {bulkChanges,careerDates,toggleTask} from '../public/planner.js'
import {reminders} from '../public/routines.js'
import {matchesStudy,safeSource,validateStudy} from '../public/study.js'

const make=(type,values={})=>({type,id:crypto.randomUUID(),title:type,...values})
const today='2028-02-28'
test('a recurring completion remains visible on its due date after advancement',async()=>{
 const repeat=make('Task',{date:today,repeat:'Daily',status:'To do'})
 let changed
 await toggleTask({rows:[repeat],save:t=>changed=t,toast:()=>{}},repeat)
 const later=make('Task',{date:'2028-02-29',status:'Done'})
 const days=weekSummary([changed,later],today)
 assert.equal(days.length,7)
 assert.equal(days[0].percent,100)
 assert.equal(days[0].completed.length,1)
 assert.equal(days[1].percent,50)
 assert.equal(days[1].queue[0].id,repeat.id)
 assert.equal(days[6].date,'2028-03-05')
 assert.equal(completedOn(later,today),false)
})
test('overdue tasks stay out of future plans and finished items stay out of reminders',()=>{
 const overdue=make('Task',{date:'2028-02-19',priority:'Low'})
 const high=make('Task',{date:today,priority:'High'})
 const low=make('Task',{date:today,priority:'Low'})
 const accepted=make('Paper',{date:today,status:'Accepted'})
 const rows=[low,overdue,accepted,high]
 assert.deepEqual(rows.filter(openDeadline),[low,overdue,high])
 const [first,next]=weekSummary(rows,today)
 assert.equal(first.total,2)
 assert.deepEqual(first.queue,[overdue,high,low])
 assert.deepEqual(next.queue,[])
 assert.equal(first.milestones.length,0)
})
test('suggestions open the blocker first, then create a draft only for a project without tasks',()=>{
 const blocked=make('Task',{date:today,dependencyId:'pending'})
 const pending=make('Task',{id:'pending'})
 const project=make('Project',{status:'Active'})
 const rows=[blocked,pending,project]
 const tips=suggestions(rows,daySummary(rows,today,today))
 assert.equal(tips[0].record,pending)
 assert.equal(tips[1].projectId,project.id)
 assert.equal(rows.length,3)
 assert.deepEqual(suggestions([],daySummary([],today,today)),[])
})
test('an overlap outranks optional project planning',()=>{
 const event=make('Event',{date:today,time:'09:00',end:'10:45'})
 const rows=[event,{...event,id:'later',time:'10:15'}]
 const day=daySummary(rows,today,today)
 assert.equal(day.overlaps.size,2)
 assert.equal(suggestions(rows,day)[0].reason,'Time conflict')
})
test('both bulk and single completion avoid reusing completed dates',async()=>{
 const item=make('Task',{date:today,repeat:'Daily',completions:['2028-02-29']})
 assert.equal(bulkChanges([item],new Set([item.id]),'status','Done')[0].date,'2028-03-01')
 assert.throws(()=>bulkChanges([item],new Set([item.id]),'date','2028-02-29'),/already complete/)
 assert.throws(()=>bulkChanges([item],new Set([item.id]),'date','2028-02-30'),/valid/)
 let saved
 await toggleTask({rows:[item],save:r=>saved=r,toast:()=>{}},item)
 assert.equal(saved.date,'2028-03-01')
})
test('inclusive recurrence counts respect leap years, skipped months and short weeks',()=>{
 assert.equal(occurrences(today,'2028-03-01','Daily'),3)
 assert.equal(occurrences(today,'2028-03-05','Weekly'),1)
 assert.equal(occurrences('2027-01-31','2027-04-30','Monthly'),2)
 assert.equal(occurrences('2028-01-29','2028-03-01','Monthly'),2)
 assert.match(calendarFile([make('Event',{date:today,time:'00:01',end:'01:00',repeat:'Daily',until:today})],'Asia/Dhaka'),/RRULE:FREQ=DAILY;COUNT=1\r\n/)
})
test('linked interviews and follow-ups appear once in reminders, day plan and calendar',()=>{
 const app=make('Application',{followup:today,interview:today})
 const event=make('Event',{date:today,time:'09:00',end:'10:00',applicationId:app.id})
 const task=make('Task',{date:today,applicationId:app.id})
 const rows=[app,event,task]
 assert.equal(careerDates([app],today).length,2)
 assert.equal(careerDates(rows,today).length,0)
 assert.equal(daySummary(rows,today,today).scheduled,2)
 assert.equal(reminders({rows,today},[task]).length,2)
 assert.equal(calendarFile(rows,'UTC').split('BEGIN:VEVENT').length-1,2)
})
test('the inventory reconciles all supported types, including preferences',()=>{
 const types='Preferences Project Course Assessment Dataset Experiment Paper Application ProfileItem Task Event Note Document Account Budget SavingsGoal Subscription Transaction'.split(' ')
 const groups=inventory(types.map(t=>make(t)))
 assert.equal(groups.reduce((n,g)=>n+g.count,0),types.length)
 assert.equal(groups.find(g=>g.page==='Research').count,3)
})
test('invalid preferences cannot break rendering or enter a restore',()=>{
 const broken=make('Preferences',{timezone:'No/Zone',currency:'??',widgets:['garbage'],options:{read:42,alerts:'no'}})
 assert.throws(()=>restorePlan([broken],[]),/timezone|currency|options|widgets|preferences/i)
 const view=safePreferences(broken)
 assert.equal(view.currency,'BDT')
 assert.equal(view.timezone,'Asia/Dhaka')
 assert.deepEqual(view.widgets,widgets)
 assert.deepEqual(view.options.read,[])
 assert.equal(view.options.alerts,false)
 assert.deepEqual(safePreferences({widgets:[]}).widgets,[])
 assert.equal(safePreferences({timezone:'UTC'}).timezone,'UTC')
})
test('research search combines normalized title, author, DOI, status and notes',()=>{
 const paper=make('Paper',{title:'Study in Bangla',doi:'10.1234/a',authors:'Example Author',status:'Draft',notes:'semester'})
 assert.ok(matchesStudy(paper,'BANGla  1234/A   author semester','Draft'))
 assert.equal(matchesStudy(paper,'author','Accepted'),false)
 assert.equal(matchesStudy(paper,'other'),false)
})
test('only HTTP sources without credentials are offered as links and duplicate dataset versions are blocked',()=>{
 assert.equal(safeSource('https://example.invalid/a'),'https://example.invalid/a')
 assert.equal(safeSource('file:///tmp/example'),'')
 assert.equal(safeSource('https://example:example@example.invalid/'),'')
 const ds=make('Dataset',{url:'https://example.invalid/a',version:'1'})
 assert.match(validateStudy({...ds,id:'two'},[ds]),/already saved/)
 assert.equal(validateStudy({...ds,id:'two',version:'2'},[ds]),undefined)
})
