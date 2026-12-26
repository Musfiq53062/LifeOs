import {test} from 'node:test'
import assert from 'node:assert/strict'
import {restorePlan} from '../public/backup.js'
import {bulkChanges} from '../public/planner.js'
import {calendarFile} from '../public/calendar-export.js'
import {scholarship,resumeText} from '../public/portfolio.js'
import {reminders,quiet,budgetLine} from '../public/routines.js'
import {localReview} from '../public/assistant.js'
import {summarize} from '../public/finance.js'
import {readFileSync} from 'node:fs'

const make=(type,fields={})=>({type,title:type,id:crypto.randomUUID(),...fields})
test('backup restores references, document history and circular backlinks without replacing existing records',()=>{
 const file={name:'v.txt',date:'2025-09-01',size:1,data:'data:text/plain;base64,YQ=='}
 const doc=make('Document',{versions:[{...file,name:'new.txt'},file]})
 const note=make('Note',{linkedIds:[doc.id]})
 doc.linkedIds=[note.id]
 const project=make('Project')
 const task=make('Task',{projectId:project.id})
 const prefs=make('Preferences')
 const {items,count,skipped}=restorePlan([note,task,project,doc,prefs],[make('Preferences')])
 assert.equal(count,4)
 assert.equal(skipped,1)
 assert.ok(items.findIndex(i=>i.id===task.id)>items.findIndex(i=>i.id===project.id))
 assert.deepEqual(items.filter(i=>i.id===doc.id).map(i=>i.revision),[undefined,1,2])
 assert.deepEqual(items.filter(i=>i.attachment).map(i=>i.attachment.name),['v.txt','new.txt'])
 assert.deepEqual(items.at(-1).links,[note.id])
 assert.equal(restorePlan([task,project],[task,project]).count,0)
})
test('restore blocks malformed files, duplicate IDs and stranded links',()=>{
 const note=make('Note')
 assert.throws(()=>restorePlan([note,note],[]),/duplicate/)
 assert.throws(()=>restorePlan([make('Task',{parentId:note.id})],[]),/missing/)
 assert.throws(()=>restorePlan([make('Document',{versions:[{name:'untrusted.txt',data:'https://example.invalid'}]})],[]),/document/)
})
test('a historical void happens before its replacement on import',()=>{
 const account=make('Account')
 const active=make('Transaction',{account:account.id})
 const voided=make('Transaction',{account:account.id,voidedAt:'2026-01-18'})
 const {items}=restorePlan([active,account,voided],[])
 assert.deepEqual(items.map(i=>i.id),[account.id,voided.id,voided.id,active.id])
 assert.equal(items[2].revision,1)
})
test('bulk task changes enforce dependencies, recurrence and selection',()=>{
 const task=make('Task',{date:'2028-02-28',repeat:'Daily',status:'To do'})
 const child=make('Task',{dependencyId:task.id})
 const rows=[task,child]
 assert.throws(()=>bulkChanges(rows,new Set([child.id]),'status','Done'),/dependency/)
 const [next]=bulkChanges(rows,new Set([task.id]),'status','Done')
 assert.equal(next.date,'2028-02-29')
 assert.deepEqual(next.completions,[task.date])
 assert.equal(next.status,'To do')
 assert.equal(task.date,'2028-02-28')
})
test('calendar escapes text, folds UTF-8 and includes event times and follow-ups',()=>{
 const data=calendarFile([make('Event',{title:'শিক্ষা'.repeat(25)+'\nEND:VEVENT',time:'09:00',end:'10:10',date:'2026-09-02',repeat:'Weekly'}),make('Application',{followup:'2026-09-04'})],'Asia/Dhaka')
 assert.ok(data.split('\r\n').every(line=>Buffer.byteLength(line)<=75))
 assert.match(data,/DTSTART;TZID=Asia\/Dhaka:20260902T090000/)
 assert.match(data,/RRULE:FREQ=WEEKLY/)
 assert.equal(data.split('\r\n').filter(l=>l==='END:VEVENT').length,2)
 assert.match(data,/DTSTART;VALUE=DATE:20260904/)
})
test('reminders handle overnight quiet periods and future recurring appointments',()=>{
 assert.ok(quiet('23:00','22:00','06:00'))
 assert.ok(quiet('05:59','22:00','06:00'))
 assert.ok(!quiet('06:00','22:00','06:00'))
 assert.ok(!quiet('08:59','09:00','10:00'))
 const rows=[make('Event',{date:'2026-05-01',repeat:'Daily',until:'2026-05-02',time:'09:00'}),make('Application',{followup:'2026-05-03'})]
 assert.deepEqual(reminders({rows,today:'2026-05-01'},[]).map(i=>i.day),['2026-05-01','2026-05-02','2026-05-03'])
})
test('budget summaries exclude unrelated categories and transfers',()=>{
 const budget=make('Budget',{currency:'BDT',date:'2026-01-01',category:'Books',amount:'100'})
 const cost=make('Transaction',{currency:'BDT',date:budget.date,kind:'Expense',category:'books',amount:'30.03'})
 const report=summarize([cost,{...cost,kind:'Transfer'},{...cost,category:'Other'}],'2026-01','BDT')
 assert.match(budgetLine([budget],report,'BDT','2026-01'),/30.03 of BDT 100.00/)
})
test('scholarship results require configured targets and a compatible scale',()=>{
 const rules={cgpa:'3.8',credits:'60'}
 const summary={cgpa:3.85,gradedCredits:60,scale:4}
 assert.match(scholarship(summary,rules),/Both targets met/)
 assert.match(scholarship({...summary,scale:3},rules),/exceeds/)
 assert.match(scholarship({...summary,cgpa:null},rules),/Add graded/)
})
test('CV and local summaries do not include unselected entries or file bytes',()=>{
 const cv=resumeText('Test','Research intern',[make('Project'),make('Paper',{status:'Accepted'}),make('Account',{title:'hidden'})])
 assert.ok(cv.indexOf('Accepted')<cv.indexOf('PROJECTS'))
 assert.ok(!cv.includes('hidden'))
 const result=localReview([make('Document',{title:'Report',attachment:{data:'excluded'}})],'2026-01-01')
 assert.ok(result.includes('[1] Report')&&!result.includes('excluded'))
})
test('deployment allows only the configured Supabase project and has no privileged credential',()=>{
 const client=readFileSync(new URL('../public/store.js',import.meta.url),'utf8')
 const url=client.match(/const url='([^']+)'/)[1]
 const config=JSON.parse(readFileSync(new URL('../vercel.json',import.meta.url)))
 const policy=config.headers[0].headers.find(h=>h.key==='Content-Security-Policy').value
 assert.equal(policy.split('connect-src ')[1].split(';')[0],"'self' "+url)
 assert.ok(!client.includes('sb_secret_')&&client.includes('sb_publishable_'))
})
