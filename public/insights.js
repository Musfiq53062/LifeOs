// All dates here are workspace calendar days, independent of the device's zone.
import {agenda,conflicts,careerDates} from './planner.js'
export const offset=(date,days)=>new Date(Date.parse(date)+days*86400000).toISOString().slice(0,10)

const terminal={
 Task:['Done'], Project:['Completed'], Assessment:['Submitted','Graded'],
 Paper:['Submitted','Accepted','Published','Rejected'],
 Application:['Applied','Interview','Offer','Accepted','Rejected','Withdrawn']
}
export function openDeadline(row){
 return Boolean(row.date && Object.hasOwn(terminal,row.type) && !terminal[row.type].includes(row.status))
}

export function completedOn(task,date){
 return task.status==='Done' && task.date===date || Boolean(task.completions?.includes(date))
}

const priority={High:0,Medium:1,Low:2}
export function byUrgency(a,b){
 return (a.date||'z').localeCompare(b.date||'z') ||
   (priority[a.priority]??3)-(priority[b.priority]??3) || a.title.localeCompare(b.title)
}

export function daySummary(rows,date,today){
 const tasks=rows.filter(r=>r.type==='Task')
 const completed=tasks.filter(t=>completedOn(t,date))
 const due=tasks.filter(t=>t.date===date&&!completedOn(t,date))
 const queue=tasks.filter(t=>openDeadline(t)&&!completedOn(t,t.date)&&(t.date===date||date===today&&t.date<date)).sort(byUrgency)
 const events=agenda(rows,date)
 const milestones=rows.filter(r=>r.type!=='Task'&&r.date===date&&openDeadline(r))
 const appointments=careerDates(rows,date).filter(({record})=>!['Accepted','Rejected','Withdrawn'].includes(record.status))
 const total=due.length+completed.length
 return {date,events,queue,completed,appointments,milestones,total,overlaps:conflicts(events),
   percent:total?Math.round(completed.length*100/total):0,
   scheduled:total+events.length+milestones.length+appointments.length}
}

export function weekSummary(rows,today){
 return Array.from({length:7},(_,i)=>daySummary(rows,offset(today,i),today))
}

// A suggestion either points at an existing item or prepares an unsaved draft.
export function suggestions(rows,day){
 const tips=[]
 const {date,queue,overlaps,events,appointments,milestones}=day
 const conflict=events.find(r=>overlaps.has(r.id))
 if(conflict)tips.push({title:conflict.title,reason:'Time conflict',action:'Check times',record:conflict})
 const first=queue[0]
 if(first){
   const dependency=first.dependencyId&&rows.find(t=>t.id===first.dependencyId&&t.status!=='Done')
   tips.push(dependency?{title:dependency.title,reason:'Blocking '+first.title,action:'Review',record:dependency}:
     {title:first.title,reason:first.date<date?'Overdue since '+first.date:'Due '+date,action:'Review task',record:first})
 }
 for(const {record,label} of appointments)tips.push({title:record.title,reason:label,action:'Review',record})
 for(const r of milestones)tips.push({title:r.title,reason:r.type+' deadline',action:'Review',record:r})
 if(!first){
   const urgent=rows.filter(r=>r.type==='Task'&&r.status!=='Done'&&r.priority==='High'&&!r.date).sort(byUrgency)[0]
   if(urgent)tips.push({title:urgent.title,reason:'High priority, no date',action:'Schedule',record:urgent})
 }
 for(const p of rows.filter(r=>r.type==='Project'&&r.status==='Active').sort(byUrgency)){
   if(!rows.some(t=>t.type==='Task'&&t.projectId===p.id&&t.status!=='Done')&&!milestones.includes(p)){
     tips.push({title:p.title,reason:'No open tasks',action:'Plan a task',projectId:p.id})
     break
   }
 }
 if(!tips.length){
   const next=rows.filter(r=>openDeadline(r)&&r.date>date).sort(byUrgency)[0]
   if(next)tips.push({title:next.title,reason:'Next deadline · '+next.date,action:'Review',record:next})
 }
 return tips.slice(0,2)
}

export const sections={
 Focus:['Focus detail'],Tasks:['Task'],Calendar:['Event'],Projects:['Project'],Academics:['Course','Assessment','Academic detail'],
 Research:['Paper','Experiment','Dataset','Research detail'],Career:['Application','ProfileItem','Career detail'],Integrations:['Snapshot'],
 Finance:['Account','Subscription','Transaction','SavingsGoal','Budget'],
 Notes:['Note'],Documents:['Document'],Settings:['Preferences']
}
export function inventory(rows,noteType=()=>'Note'){
 const counts=new Map()
 for(const r of rows){
   const type=r.type==='Note'?noteType(r):r.type
   counts.set(type,(counts.get(type)||0)+1)
 }
 return Object.entries(sections).map(([page,types])=>({
   page,count:types.reduce((n,k)=>n+(counts.get(k)||0),0),
   types:types.filter(t=>counts.has(t)).map(t=>[t,counts.get(t)])
 }))
}
