import {validDate,validTime,validTimestamp,uuid} from './validation.js'
import {agenda} from './planner.js'
import {quiet} from './routines.js'
export const EXECUTION_FOLDER='Personal Execution Engine',EXECUTION_TAG='execution:v1'
const format='lifeos-execution-1'
export const executionSchemas={
 Inbox:{fields:{body:{label:'Captured details',type:'textarea',max:10000},state:{label:'Inbox state',options:['Unprocessed','Converted','Archived'],required:true},createdOn:{label:'Captured on',type:'date',required:true}},types:['Task','Event','Application','Note'],min:0,max:1},
 Capacity:{fields:{day:{label:'Day',type:'date',required:true},minutes:{label:'Available minutes before meetings',type:'number',min:0,max:1440,required:true}},types:[],min:0,max:0},
 Plan:{fields:{day:{label:'Planned date',type:'date',required:true},planned:{label:'Planned minutes',type:'number',min:1,max:1440,required:true},state:{label:'Execution state',options:['Planned','Completed','Deferred'],required:true},actual:{label:'Actual minutes (blank if unknown)',type:'number',min:0,max:1440},completedOn:{label:'Completion date',type:'date'},reflection:{label:'Execution notes',type:'textarea',max:10000}},types:['Task'],min:1,max:1},
 Completion:{fields:{day:{label:'Completion day',type:'date',required:true},state:{label:'Transition',options:['Completed','Reopened'],required:true},timestamp:{label:'Recorded timestamp',type:'timestamp'},occurrenceDueOn:{label:'Recurring occurrence due date',type:'date'}},types:['Task'],min:1,max:1},
 Review:{fields:{day:{label:'Review date',type:'date',required:true},period:{label:'Review period',options:['Daily','Weekly'],required:true},wins:{label:'What worked',type:'textarea',max:10000},blockers:{label:'What was blocked',type:'textarea',max:10000},next:{label:'Next priorities / improvements',type:'textarea',max:10000}},types:[],min:0,max:0},
 Reminder:{fields:{day:{label:'Start date',type:'date',required:true},time:{label:'Reminder time',type:'time',required:true},repeat:{label:'Recurrence',options:['Never','Daily','Weekly'],required:true},until:{label:'Last date (optional)',type:'date'},enabled:{label:'Enabled',options:['Yes','No'],required:true},acknowledgedOn:{label:'Acknowledged date',type:'date'},acknowledgedTime:{label:'Acknowledged time',type:'time'}},types:['Task','Event','Paper','Application','Assessment','Note'],min:1,max:1}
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
 if(input.kind==='Reminder'&&Boolean(fields.acknowledgedOn)!==Boolean(fields.acknowledgedTime))throw Error('Invalid reminder acknowledgment.')
 if(rows){
  for(const link of linkedIds){const r=rows.find(x=>x.id===link);if(!r||!schema.types.includes(r.type))throw Error('Missing or incompatible linked record.')}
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
const toMinutes=time=>Number(time.slice(0,2))*60+Number(time.slice(3))
export function calendarMinutes(rows,day){
 const intervals=agenda(rows.filter(r=>r.type==='Event'&&validTime(r.time)&&validTime(r.end)&&r.time<r.end),day).map(r=>[toMinutes(r.time),toMinutes(r.end)]).sort((a,b)=>a[0]-b[0]);let sum=0,end=-1
 for(const [start,stop] of intervals){sum+=Math.max(0,stop-Math.max(start,end));end=Math.max(end,stop)}return sum
}
export function dailyBudget(rows,day){
 const capacity=executionEntries(rows,'Capacity').find(x=>x.fields.day===day)?.fields.minutes??null
 const entries=executionEntries(rows,'Plan').filter(e=>e.fields.day===day),meetings=calendarMinutes(rows,day)
 const planned=entries.filter(e=>e.fields.state!=='Deferred').reduce((n,e)=>n+e.fields.planned,0)
 const actual=entries.filter(e=>e.fields.actual!==undefined).reduce((n,e)=>n+e.fields.actual,0)
 const recordedCount=entries.filter(e=>e.fields.actual!==undefined).length
 return {day,capacity,meetings,planned,actual,recordedCount,remaining:capacity===null?null:capacity-meetings-planned,entries}
}
export function weeklyBudget(rows,start){return Array.from({length:7},(_,i)=>dailyBudget(rows,shiftDay(start,i)))}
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
   const f=rule.fields;if(occurs(f,day))results.push({key:`${rule.id}|${day}|${f.time}`,ruleId:rule.id,recordId:record.id,title:rule.title,day,time:f.time,acknowledged:f.acknowledgedOn===day&&f.acknowledgedTime===f.time})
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
const icsEscape=s=>String(s).replaceAll('\\','\\\\').replace(/\r\n?|\n/g,'\\n').replace(/([;,])/g,'\\$1')
function fold(line){let out='',n=0;for(const char of line){const size=new TextEncoder().encode(char).length;if(n+size>75){out+='\r\n ';n=1}out+=char;n+=size}return out}
export function reminderCalendar(rows,start,zone,days=30,now=new Date()){
 try{new Intl.DateTimeFormat('en',{timeZone:zone})}catch{throw Error('Invalid calendar timezone.')}
 if(typeof zone!=='string'||!/^[-A-Za-z0-9_+\/]+$/.test(zone))throw Error('Invalid calendar timezone.')
 const lines=['BEGIN:VCALENDAR','VERSION:2.0','PRODID:-//LifeOS//Personal reminders//EN','CALSCALE:GREGORIAN','X-WR-TIMEZONE:'+zone];const stamp=now.toISOString().replace(/[-:]/g,'').replace(/\.\d+Z$/,'Z')
 for(const e of reminderSchedule(rows,start,days)){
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
