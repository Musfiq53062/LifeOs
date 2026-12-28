import {validDate,validTime,validTimestamp,uuid} from './validation.js'
import {agenda} from './planner.js'
import {quiet} from './routines.js'
import {parseIntegrationNote,calendarDisplay} from './integration-model.js'
import {parseResearchNote} from './research-model.js'
import {parseAcademicCareerNote} from './academic-career-model.js'
export const EXECUTION_FOLDER='Personal Execution Engine',EXECUTION_TAG='execution:v1'
const format='lifeos-execution-1'
export const executionSchemas={
 Inbox:{fields:{body:{label:'Captured details',type:'textarea',max:10000},state:{label:'Inbox state',options:['Unprocessed','Converted','Archived'],required:true},createdOn:{label:'Captured on',type:'date',required:true}},types:['Task','Event','Application','Note'],min:0,max:1},
 Capacity:{fields:{day:{label:'Day',type:'date',required:true},minutes:{label:'Available minutes before meetings',type:'number',min:0,max:1440,required:true}},types:[],min:0,max:0},
 Plan:{fields:{day:{label:'Planned date',type:'date',required:true},planned:{label:'Planned minutes',type:'number',min:1,max:1440,required:true},state:{label:'Execution state',options:['Planned','Completed','Deferred'],required:true},actual:{label:'Actual minutes (blank if unknown)',type:'number',min:0,max:1440},completedOn:{label:'Completion date',type:'date'},reflection:{label:'Execution notes',type:'textarea',max:10000}},types:['Task','Note'],min:1,max:1},
 Completion:{fields:{day:{label:'Completion day',type:'date',required:true},state:{label:'Transition',options:['Completed','Reopened'],required:true},timestamp:{label:'Recorded timestamp',type:'timestamp'},occurrenceDueOn:{label:'Recurring occurrence due date',type:'date'}},types:['Task'],min:1,max:1},
 Review:{fields:{day:{label:'Review date',type:'date',required:true},period:{label:'Review period',options:['Daily','Weekly'],required:true},wins:{label:'What worked',type:'textarea',max:10000},blockers:{label:'What was blocked',type:'textarea',max:10000},next:{label:'Next priorities / improvements',type:'textarea',max:10000}},types:[],min:0,max:0},
 Reminder:{fields:{day:{label:'Start date',type:'date',required:true},time:{label:'Reminder time',type:'time',required:true},repeat:{label:'Recurrence',options:['Never','Daily','Weekly'],required:true},until:{label:'Last date (optional)',type:'date'},enabled:{label:'Enabled',options:['Yes','No'],required:true},acknowledgedOn:{label:'Acknowledged date',type:'date'},acknowledgedTime:{label:'Acknowledged time',type:'time'},alertClaimOn:{label:'Browser alert reserved date',type:'date'},alertClaimTime:{label:'Browser alert reserved time',type:'time'}},types:['Task','Event','Paper','Application','Assessment','Note'],min:1,max:1}
}
const plain=v=>v!==null&&typeof v==='object'&&!Array.isArray(v)&&[Object.prototype,null].includes(Object.getPrototypeOf(v))
const text=(v,max)=>typeof v==='string'&&v.length<=max&&!v.includes('\0')
const blank=v=>v===undefined||v===null||v===''
export function isExecutionNote(r){return r?.type==='Note'&&(r.folder===EXECUTION_FOLDER||r.tags===EXECUTION_TAG)}
function check(input,id,rows){
 if(!plain(input)||!Object.hasOwn(executionSchemas,input.kind)||typeof input.title!=='string'||!input.title.trim()||!text(input.title,250)||/[\r\n]/.test(input.title)||!plain(input.fields)||Object.keys(input).some(k=>!['kind','title','fields','linkedIds','projectId'].includes(k)))throw Error('Invalid execution record.')
 const schema=executionSchemas[input.kind],fields={}
 for(const key of Object.keys(input.fields))if(!Object.hasOwn(schema.fields,key))throw Error('Unknown execution field.')
 for(const [key,s] of Object.entries(schema.fields)){
  const value=input.fields[key]
  if(blank(value)){if(s.required)throw Error(s.label+' is required.');continue}
  const valid=s.options?s.options.includes(value):s.type==='date'?validDate(value):s.type==='time'?validTime(value):s.type==='timestamp'?validTimestamp(value):s.type==='number'?typeof value==='number'&&Number.isSafeInteger(value)&&value>=s.min&&value<=s.max:text(value,s.max||500)
  if(!valid)throw Error('Invalid '+s.label+'.')
  fields[key]=value
 }
 const linkedIds=input.linkedIds??[]
 if(!Array.isArray(linkedIds)||linkedIds.length<schema.min||linkedIds.length>schema.max||new Set(linkedIds.map(String)).size!==linkedIds.length||linkedIds.some(x=>!uuid.test(x)||id===x))throw Error('Invalid execution links.')
 if(id&&!uuid.test(id)||input.projectId&&!uuid.test(input.projectId))throw Error('Invalid execution identifier.')
 if(input.kind==='Inbox'&&((fields.state==='Converted')!==Boolean(linkedIds.length)))throw Error('Converted inbox items need exactly one destination; other states must be unlinked.')
 if(input.kind==='Plan'&&((fields.state==='Completed')!==Boolean(fields.completedOn)))throw Error('Completed plan entries require completion date, not other states.')
 if(input.kind==='Plan'&&fields.completedOn&&fields.completedOn<fields.day)throw Error('Completion cannot precede the planned date.')
 if(input.kind==='Reminder'&&fields.until&&fields.until<fields.day)throw Error('Reminder end must not precede its start.')
 if(input.kind==='Reminder'&&(Boolean(fields.acknowledgedOn)!==Boolean(fields.acknowledgedTime)||Boolean(fields.alertClaimOn)!==Boolean(fields.alertClaimTime)))throw Error('Invalid reminder acknowledgment or alert reservation.')
 if(rows){
  for(const link of linkedIds){const r=rows.find(x=>x.id===link);if(!r||!schema.types.includes(r.type)||input.kind==='Plan'&&!isPlannable(r,rows))throw Error('Missing or incompatible linked record.')}
  if(input.projectId&&!rows.some(r=>r.id===input.projectId&&r.type==='Project'))throw Error('Missing linked project.')
  if(input.kind==='Capacity'&&rows.some(r=>r.id!==id&&parseExecutionNote(r)?.kind==='Capacity'&&parseExecutionNote(r).fields.day===fields.day))throw Error('A capacity record already exists for this day.')
  if(input.kind==='Plan'&&rows.some(r=>r.id!==id&&parseExecutionNote(r)?.kind==='Plan'&&parseExecutionNote(r).fields.day===fields.day&&r.linkedIds?.includes(linkedIds[0])))throw Error('This task already has a plan entry for this day.')
 }
 return {id,kind:input.kind,title:input.title.trim(),fields,linkedIds,projectId:input.projectId||''}
}
export function makeExecutionNote(input,id,rows){
 const m=check(input,id,rows),result={type:'Note',title:m.title,folder:EXECUTION_FOLDER,tags:EXECUTION_TAG,notes:JSON.stringify({format,kind:m.kind,fields:m.fields}),linkedIds:m.linkedIds}
 if(id)result.id=id;if(m.projectId)result.projectId=m.projectId
 return result
}
export function parseExecutionNote(row,rows){
 try{if(!isExecutionNote(row)||row.folder!==EXECUTION_FOLDER||row.tags!==EXECUTION_TAG||!uuid.test(row.id)||typeof row.notes!=='string'||row.notes.length>100000)return null;const data=JSON.parse(row.notes);if(!plain(data)||data.format!==format||Object.keys(data).some(k=>!['format','kind','fields'].includes(k)))return null;return check({kind:data.kind,title:row.title,fields:data.fields,linkedIds:row.linkedIds||[],projectId:row.projectId},row.id,rows)}catch{return null}
}
export function executionEntries(rows,kind){return rows.map(r=>parseExecutionNote(r,rows)).filter(m=>m&&(!kind||m.kind===kind))}
export const shiftDay=(day,n)=>new Date(Date.parse(day)+n*86400000).toISOString().slice(0,10)
export function rankTasks(rows,today){
 const byId=new Map(rows.map(r=>[r.id,r]))
 const ready=[],blocked=[]
 for(const task of rows.filter(r=>r.type==='Task'&&r.status!=='Done')){
  const dep=byId.get(task.dependencyId),reason=[];let score=0
  if(task.date&&validDate(task.date)){
   const days=(Date.parse(task.date)-Date.parse(today))/86400000
   if(days<0){score+=100;reason.push('Overdue (+100)')}
   else if(days===0){score+=80;reason.push('Due today (+80)')}
   else if(days<=3){score+=50;reason.push('Due within three days (+50)')}
   else if(days<=7){score+=25;reason.push('Due this week (+25)')}
  }
  const p={High:30,Medium:15,Low:0}[task.priority]??0;score+=p;reason.push(`${task.priority||'Unspecified'} priority (+${p})`)
  if(task.status==='In progress'){score+=10;reason.push('In progress (+10)')}
  const item={task,score,reason:reason.join(' · ')}
  if(task.dependencyId&&dep?.status!=='Done'){blocked.push({...item,blocker:dep?.title||'Missing dependency'});continue}
  ready.push(item)
 }
 const order=(a,b)=>b.score-a.score||(a.task.date||'9999').localeCompare(b.task.date||'9999')||a.task.title.localeCompare(b.task.title)
 return {ready:ready.sort(order),blocked:blocked.sort(order)}
}
export function isPlannable(row,rows){
 return row?.type==='Task'||parseResearchNote(row,rows)?.kind==='Research task'||parseAcademicCareerNote(row,rows)?.kind==='Study plan'
}
export function crossAreaQueue(rows,day){
 const ready=[],blocked=[]
 for(const row of rows){
  const research=parseResearchNote(row,rows),academic=parseAcademicCareerNote(row,rows)
  const f=research?.kind==='Research task'?research.fields:academic?.kind==='Study plan'?academic.fields:null
  if(!f||['Done','Completed','Skipped'].includes(f.status))continue
  const source=research?.kind==='Research task'?'Research':'Study',date=f.dueDate||f.studyDate||'',planned=f.plannedMinutes||null
  const reason=[source,f.status,f.priority,date?date<day?'Overdue '+date:date===day?'Scheduled today':'Scheduled '+date:'No deadline'].filter(Boolean).join(' · ')
  const item={row,source,date,planned,reason,blocker:f.status==='Blocked'?(f.blocker||'Blocked'):'',priority:f.priority}
  ;(item.blocker?blocked:ready).push(item)
 }
 const order=(a,b)=>(a.date||'9999').localeCompare(b.date||'9999')||({High:0,Medium:1,Low:2}[a.priority]??3)-({High:0,Medium:1,Low:2}[b.priority]??3)||a.row.title.localeCompare(b.row.title)
 return {ready:ready.sort(order),blocked:blocked.sort(order)}
}
const toMinutes=time=>Number(time.slice(0,2))*60+Number(time.slice(3))
function unionMinutes(intervals){let sum=0,end=-1
 for(const [start,stop] of intervals.slice().sort((a,b)=>a[0]-b[0])){sum+=Math.max(0,stop-Math.max(start,end));end=Math.max(end,stop)}return sum
}
export function calendarBudget(rows,day,{includeSnapshots=false,timezone='UTC'}={}){
 const local=agenda(rows.filter(r=>r.type==='Event'&&validTime(r.time)&&validTime(r.end)&&r.time<r.end),day).map(r=>[toMinutes(r.time),toMinutes(r.end)])
 const latest=new Map(), imported=[]
 if(includeSnapshots)for(const row of rows){const n=parseIntegrationNote(row,rows);if(n?.kind!=='calendar')continue;const key=n.source.normalize('NFC').trim().toLowerCase();if(!latest.has(key)||latest.get(key).importedAt<n.importedAt)latest.set(key,n)}
 const covered=new Map()
 for(const [key,n] of latest){
  if(n.data.start<=day&&n.data.end>=day)covered.set(key,n.importedAt)
  for(const occurrence of n.data.occurrences){
   if(occurrence.allDay)continue
   try{const d=calendarDisplay(occurrence,timezone);if(d.start>day||d.end<day)continue;const start=d.start<day?0:toMinutes(d.startTime),end=d.end>day?1440:toMinutes(d.endTime);if(end>start){imported.push([start,end]);covered.set(key,n.importedAt)}}catch{/* Never infer time from an unsupported timestamp. */}
  }
 }
 const minutes=unionMinutes([...local,...imported]),localMinutes=unionMinutes(local)
 return {minutes,localMinutes,addedSnapshotMinutes:minutes-localMinutes,snapshotCount:covered.size,oldestSnapshot:[...covered.values()].sort()[0]||null}
}
export function calendarMinutes(rows,day,options){return calendarBudget(rows,day,options).minutes}
export function dailyBudget(rows,day,options){
 const capacity=executionEntries(rows,'Capacity').find(x=>x.fields.day===day)?.fields.minutes??null
 const entries=executionEntries(rows,'Plan').filter(e=>e.fields.day===day),calendar=calendarBudget(rows,day,options),meetings=calendar.minutes
 const planned=entries.filter(e=>e.fields.state!=='Deferred').reduce((n,e)=>n+e.fields.planned,0)
 const actual=entries.filter(e=>e.fields.actual!==undefined).reduce((n,e)=>n+e.fields.actual,0)
 const recordedCount=entries.filter(e=>e.fields.actual!==undefined).length
 return {day,capacity,meetings,planned,actual,recordedCount,remaining:capacity===null?null:capacity-meetings-planned,entries,calendar}
}
export function weeklyBudget(rows,start,options){return Array.from({length:7},(_,i)=>dailyBudget(rows,shiftDay(start,i),options))}
export function completionHistory(rows,start,end){
 const completed=executionEntries(rows,'Plan').filter(e=>e.fields.state==='Completed'&&e.fields.completedOn>=start&&e.fields.completedOn<=end)
 const recurring=rows.filter(r=>r.type==='Task').flatMap(r=>(r.completions||[]).filter(d=>validDate(d)&&d>=start&&d<=end).map(day=>({id:r.id,title:r.title,day})))
 const transitions=executionEntries(rows,'Completion').filter(e=>e.fields.day>=start&&e.fields.day<=end)
 return {completed,recurring,transitions}
}
function occurs(f,day){return day>=f.day&&(!f.until||day<=f.until)&&(day===f.day||f.repeat==='Daily'||f.repeat==='Weekly'&&(Date.parse(day)-Date.parse(f.day))%(7*86400000)===0)}
export function reminderSchedule(rows,start,days=7){
 if(!validDate(start)||!Number.isInteger(days)||days<1||days>31)throw Error('Choose up to 31 valid reminder days.')
 const rules=executionEntries(rows,'Reminder').filter(r=>r.fields.enabled==='Yes')
 const results=[]
 for(let i=0;i<days;i++){
  const day=shiftDay(start,i)
  for(const rule of rules){
   const record=rows.find(r=>r.id===rule.linkedIds[0]);if(!record||record.type==='Task'&&record.status==='Done'||record.type==='Application'&&['Rejected','Withdrawn','Accepted'].includes(record.status))continue
   const f=rule.fields;if(occurs(f,day))results.push({key:`${rule.id}|${day}|${f.time}`,ruleId:rule.id,recordId:record.id,title:rule.title,day,time:f.time,acknowledged:f.acknowledgedOn===day&&f.acknowledgedTime===f.time,alertClaimed:f.alertClaimOn===day&&f.alertClaimTime===f.time})
  }
 }
 return results.sort((a,b)=>(a.day+a.time).localeCompare(b.day+b.time)||a.key.localeCompare(b.key))
}
// Caller owns persisted delivery receipts; pure function returns undelivered due candidates.
// During quiet hours nothing is released; occurrences missed earlier today can be released after quiet hours.
export function dueReminders(rows,{day,time,quietStart='',quietEnd='',delivered=[]}){
 if(!validDate(day)||!validTime(time)||Boolean(quietStart)!==Boolean(quietEnd)||quietStart&&(!validTime(quietStart)||!validTime(quietEnd)))throw Error('Invalid reminder clock.')
 if(quiet(time,quietStart,quietEnd))return []
 const seen=new Set(delivered);return reminderSchedule(rows,day,1).filter(r=>r.time<=time&&!r.acknowledged&&!seen.has(r.key))
}
// Reserving an alert before a best-effort active-tab delivery prevents retry storms. It is not a delivery receipt.
export function alertCandidates(rows,clock){return dueReminders(rows,clock).filter(r=>!r.alertClaimed)}
const icsEscape=s=>String(s).replaceAll('\\','\\\\').replace(/\r\n?|\n/g,'\\n').replace(/([;,])/g,'\\$1')
function fold(line){let out='',n=0;for(const char of line){const size=new TextEncoder().encode(char).length;if(n+size>75){out+='\r\n ';n=1}out+=char;n+=size}return out}
export function calendarAlarmPreview(rows,start,days=30,{quietStart='',quietEnd='',omitAcknowledged=true}={}){
 if(Boolean(quietStart)!==Boolean(quietEnd)||quietStart&&(!validTime(quietStart)||!validTime(quietEnd)))throw Error('Invalid quiet hours.')
 const events=reminderSchedule(rows,start,days),included=[],omittedQuiet=[],omittedAcknowledged=[]
 for(const e of events){if(omitAcknowledged&&e.acknowledged)omittedAcknowledged.push(e);else if(quiet(e.time,quietStart,quietEnd))omittedQuiet.push(e);else included.push(e)}
 return {included,omittedQuiet,omittedAcknowledged}
}
export function reminderCalendar(rows,start,zone,days=30,now=new Date(),options={}){
 try{new Intl.DateTimeFormat('en',{timeZone:zone})}catch{throw Error('Invalid calendar timezone.')}
 if(typeof zone!=='string'||!/^[-A-Za-z0-9_+\/]+$/.test(zone))throw Error('Invalid calendar timezone.')
 const lines=['BEGIN:VCALENDAR','VERSION:2.0','PRODID:-//LifeOS//Personal reminders//EN','CALSCALE:GREGORIAN','X-WR-TIMEZONE:'+zone];const stamp=now.toISOString().replace(/[-:]/g,'').replace(/\.\d+Z$/,'Z')
 for(const e of calendarAlarmPreview(rows,start,days,options).included){
  const at=e.day.replaceAll('-','')+'T'+e.time.replace(':','')+'00'
  lines.push('BEGIN:VEVENT','UID:'+icsEscape(e.key)+'@lifeos','DTSTAMP:'+stamp,'DTSTART;TZID='+zone+':'+at,'SUMMARY:LifeOS reminder','BEGIN:VALARM','ACTION:DISPLAY','DESCRIPTION:LifeOS reminder','TRIGGER:PT0M','END:VALARM','END:VEVENT')
 }
 lines.push('END:VCALENDAR');return lines.map(fold).join('\r\n')+'\r\n'
}

// Record actual operation time for new transitions; never backfill timestamps for historical due dates.
export function completionNoteForTask(before,after,day,now=new Date().toISOString()){
 if(after?.type!=='Task'||!after.id||!validDate(day))return null
 const due=['Daily','Weekly'].includes(after.repeat)?(after.completions||[]).find(d=>!(before?.completions||[]).includes(d)):null
 const state=due?'Completed':!['Daily','Weekly'].includes(after.repeat)&&before?.status!==after.status?(after.status==='Done'?'Completed':before?.status==='Done'?'Reopened':null):null;if(!state)return null
 return makeExecutionNote({kind:'Completion',title:(state+' · '+after.title).slice(0,250).replace(/[\r\n]/g,' '),fields:{day,state,timestamp:now,...(due?{occurrenceDueOn:due}:{})},linkedIds:[after.id],projectId:after.projectId},undefined)
}
