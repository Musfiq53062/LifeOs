import {changePassword} from './store.js'
import {restoreDialog,exportBackup} from './backup.js'
import {reminderOptions,reminderList,weeklyReview,budgetLine} from './routines.js'
import {toggleTask} from './planner.js'
import {parseAcademicCareerNote,academicCareerSummary} from './academic-career-model.js'
import {focusPanel} from './focus.js'
import {profileImportDialog} from './profile-import.js'
import {isExecutionNote} from './execution-model.js'
import {isIntegrationNote} from './integration-model.js'
import {isResearchNote,portfolioSummary} from './research-model.js'
import {money,summarize} from './finance.js'
import {currencies,widgets,zones,themes} from './preferences.js'
import {byUrgency,inventory,openDeadline,suggestions,weekSummary} from './insights.js'
export {openDeadline}

const dateText=(date,format={day:'numeric',month:'short'})=>new Date(date).toLocaleDateString('en-GB',{...format,timeZone:'UTC'})
const plural=(n,name)=>n+' '+name+(n===1?'':'s')
function weekStrip(ctx,days,day){
 const mark=(flag,kind)=>flag?'<i class="'+kind+'"></i>':''
 return '<div class="week-strip" role="group" aria-label="Plan the next seven days">'+days.map(d=>{
   const label=dateText(d.date,{weekday:'long',day:'numeric',month:'long'})
   const selected=d===day
   const counts=plural(d.scheduled,'item')
   const dots=mark(d.total,'task-dot')+mark(d.events.length,'event-dot')+mark(d.appointments.length+d.milestones.length,'due-dot')
   return ctx.action('<span>'+(d.date===ctx.today?'Today':dateText(d.date,{weekday:'short'}))+'</span><strong>'+Number(d.date.slice(-2))+'</strong><span class="day-marks" aria-hidden="true">'+dots+'</span>',()=>{
     ctx.planDate=d.date
     ctx.refresh()
     document.querySelector('.week-strip [aria-pressed=true]')?.focus({preventScroll:true})
   },'day-button'+(selected?' chosen':''),label+', '+counts,{'aria-pressed':selected,title:counts})
 }).join('')+'</div>'
}
function librarySummary(ctx){
 const {rows,button,go,esc}=ctx
 const items=inventory(rows,row=>{
   if(isResearchNote(row))return 'Research detail'
   if(isExecutionNote(row))return 'Focus detail'
   if(isIntegrationNote(row))return 'Snapshot'
   const note=parseAcademicCareerNote(row)
   if(note)return ['Degree audit','Transcript','Academic milestone','Study plan'].includes(note.kind)?'Academic detail':'Career detail'
   return 'Note'
 })
 const labels={ProfileItem:'Profile',SavingsGoal:'Savings goal',Preferences:'Preferences'}
 return '<section class="panel inventory"><div class="spread"><h2>Workspace records</h2><span class="pill">'+rows.length+' total</span></div><p class="muted">Includes preferences and linked records such as evidence and completion history. Each document counts once.</p>'+
 items.map(({page,count,types})=>'<div class="item"><div class="grow">'+button(page,()=>go(page),'plain')+
 '<div class="small muted">'+types.map(([type,n])=>esc(labels[type]||type)+' · '+n).join('  /  ')+'</div></div><b>'+count+'</b></div>').join('')+'</section>'
}
export function overview(ctx){
 const {page,rows,today,button,edit,esc,go,settings}=ctx
 const of=type=>rows.filter(r=>r.type===type)
 const dated=rows.filter(openDeadline).sort(byUrgency)
 if(page==='Notifications')return reminderList(ctx,dated)
 const {currency}=settings
 const report=summarize(rows,today.slice(0,7),currency)
 const {ledger,transcripts}=academicCareerSummary(rows,today)
 const transcript=transcripts.length===1?transcripts[0].fields:null
 const academic=transcript||ledger
 const gradeInfo=(transcript?'Confirmed transcript · '+transcript.asOf:'Course ledger')+(academic.gradedCredits==null?'':' · '+Number(Number(academic.gradedCredits).toFixed(2))+' graded credits')
 const research=portfolioSummary(rows)
 const projects=of('Project').filter(p=>p.status==='Active').sort(byUrgency)
 const tasks=of('Task')
 if(page==='Analytics'){
   const stats=[
    ['Completed tasks',tasks.filter(t=>t.status==='Done').length+' / '+tasks.length,'Tasks currently marked Done'],
    ['Time logged',tasks.reduce((n,t)=>n+Number(t.minutes||0),0)+' min','Total minutes on tasks'],
    [transcript?'CGPA':'Course average',academic.cgpa==null?'—':Number(academic.cgpa).toFixed(2),gradeInfo],
  ['Accepted papers',research.acceptedCount,'Verified portfolio only'],
  ['Published papers',research.publishedPaperCount,'Publication source evidence only'],
  ['Published datasets',research.datasetCount,'Verified publication evidence only'],
    ['Monthly net',money(report.net,currency),'Excludes transfers and voids'],
    ['Active projects',projects.length,'Projects marked Active']
   ]
   return weeklyReview(ctx)+'<div class="grid">'+stats.map(([name,value,info])=>`<section class="panel"><h2>${name}</h2><div class="metric">${esc(value)}</div><p class="muted">${esc(info)}</p></section>`).join('')+'</div>'+librarySummary(ctx)
 }
 const days=weekSummary(rows,today)
 const day=days.find(d=>d.date===ctx.planDate)||days[0]
 const {date,events,overlaps,queue,completed,total,percent,appointments}=day
 const now=date===today
 const stamp=now?'Today':dateText(date,{weekday:'short',month:'short',day:'numeric'})
 const queuedIds=new Set(queue.map(t=>t.id))
 const upcoming=dated.filter(r=>!queuedIds.has(r.id))
 const overdue=dated.filter(r=>r.date<today).length
 const empty=(title,label,act)=>`<div class="quiet-empty"><span>${esc(title)}</span>${label?button(label,act,'link'):''}</div>`
 const item=(r,detail='',extra='')=>`<div class="item">${r.type==='Task'?ctx.action('○',()=>toggleTask(ctx,r),'plain check','Complete '+r.title):''}<div class="grow">${button(r.title,()=>edit(r.type,r),'plain')}<div class="muted small">${esc(detail)}</div></div>${extra}</div>`
 const eventList=events.map(r=>item(r,r.time+' – '+r.end,overlaps.has(r.id)?'<span class="danger pill">Overlap</span>':'')).join('')+
    appointments.map(a=>item(a.record,a.label)).join('')
 const due=list=>list.map(r=>item(r,[r.type,r.date<today?'Overdue':'',dateText(r.date)].filter(Boolean).join(' · '),r.priority?'<span class="pill">'+esc(r.priority)+'</span>':'')).join('')
 function panel(name,body,dest=name){
   return `<section class="panel home-card"><div class="spread"><h2>${name}</h2>${ctx.action('View all <span aria-hidden="true">→</span>',()=>go(dest),'link','View all '+dest.toLowerCase())}</div>${body}</section>`
 }
 const list=projects.slice(0,4).map(p=>{
   const work=tasks.filter(t=>t.projectId===p.id)
   const completed=work.filter(t=>t.status==='Done').length
   const detail=[p.category,work.length?completed+' of '+work.length+' tasks done':'',p.date&&dateText(p.date)].filter(Boolean).join(' · ')
   return item(p,detail,ctx.action('+ Task',()=>edit('Task',{projectId:p.id,date}),'link','Add task to '+p.title))
 }).join('')
 const cards={
  Focus:focusPanel(ctx,true),
  Tasks:panel(now?'Task queue':'Tasks · '+stamp,due(queue.slice(0,6))||empty(total?'All due tasks complete.':'No tasks due.','＋ Plan a task',()=>edit('Task',{date})),'Tasks'),
  Calendar:panel(now?'Today’s agenda':'Agenda · '+stamp,eventList||empty('No events scheduled.','＋ Schedule an event',()=>edit('Event',{date})),'Calendar'),
  Projects:panel('Active projects',list||empty('Nothing in progress.','＋ Start a project',()=>edit('Project')),'Projects'),
  Finance:panel('This month',of('Account').some(a=>a.currency===currency)?
     `<div class="metric">${esc(money(report.net,currency))}</div><small>Net · ${esc(money(report.expense,currency))} spent</small><p>${esc(budgetLine(rows,report,currency,today.slice(0,7)))}</p>`:empty('No '+currency+' accounts.','Open finances',()=>go('Finance')),'Finance'),
  Deadlines:panel('Other deadlines',due(upcoming.slice(0,5))||empty('No other deadlines.'),'Notifications'),
  Academics:panel('Academics',academic.cgpa==null?empty(ledger.credits?'Review missing grades or mixed scales.':'No grades recorded.','Review grades',()=>go('Academics')):`<div class="metric">${Number(academic.cgpa).toFixed(2)} / ${esc(academic.scale)}</div><small>${esc(gradeInfo)}</small>`),
 Research:panel('Research',`<div class="grid"><div><span class="muted">Accepted papers</span><div class="metric">${research.acceptedCount}</div></div><div><span class="muted">Published datasets</span><div class="metric">${research.datasetCount}</div></div></div><small>Only records with confirmed evidence count here.</small>`)
 }
 const order=settings.widgets||widgets
 const tips=suggestions(rows,day)
 const next=tips.map(t=>`<div class="next-row"><div class="grow"><small>${esc(t.reason)}</small><strong>${esc(t.title)}</strong></div>
 ${button(t.action,()=>t.record?edit(t.record.type,t.record):edit('Task',{date,projectId:t.projectId}))}</div>`).join('')
 const columns=globalThis.matchMedia?.('(max-width:980px)')?.matches?1:2
 const line=[plural(events.length+appointments.length,'event'),plural(day.milestones.length,'deadline'),now&&overdue?overdue+' overdue':'',settings.timezone].filter(Boolean).join(' · ')
 const headline=total?(total===1&&completed.length===1?'One task complete':completed.length+' of '+total+(total===1?' task':' tasks')+' complete'):now?'Plan your day':'Plan '+dateText(date,{weekday:'long'})
 return `<section class="plan"><div class="hero spread"><div class="stack grow"><div><div class="overline">${esc(stamp)} · Daily progress</div><div class="metric">${headline}</div><p class="muted">${esc(line)}</p></div>
 <div class="row">${button('＋ Add task',()=>edit('Task',{date}),'primary')}${button('Write a note',()=>edit('Note'))}</div></div>
 ${total?'<div class="ring" style="--pct:'+percent+'%"><b>'+percent+'%</b></div>':''}</div>
 ${weekStrip(ctx,days,day)}</section>
 ${next?'<section class="next-up"><div class="overline">Suggested next steps</div><div class="suggestions">'+next+'</div></section>':''}
 <div class="overview">${Array.from({length:columns},(_,i)=>`<div class="stack">${order.filter((_,j)=>j%columns===i).map(k=>cards[k]).join('')}</div>`).join('')}</div>`
}
export function preferences(ctx){
 const {settings:s,button,save,esc}=ctx
 const order=s.widgets||widgets
 const member=ctx.member
 const account=member?.is_admin?`<section class="panel stack"><div class="spread"><h2>Signed-in account</h2><span class="pill accent">Admin</span></div>
 <div><strong>${esc(member.email)}</strong><p class="muted">Email verified · Administrator access</p></div>
 <p class="muted">Open Users in the sidebar to view the account directory.</p>
 ${button('Change password',changePassword)}</section>`:''
 const update=patch=>save({...s,type:'Preferences',title:'Preferences',...patch})
 function profile(){
  ctx.form('Preferences',{...s,title:s.name||'My workspace'},[
   {key:'theme',label:'Appearance',type:'select',options:themes},
   {key:'currency',label:'Currency',type:'select',options:currencies},
   {key:'timezone',label:'Time zone',type:'select',options:zones.includes(s.timezone)?zones:[s.timezone,...zones]}
  ],{noNotes:true,noDelete:true,titleLabel:'Display name',submit:r=>update({...r,name:r.title})})
 }
 return `<div class="grid"><div class="stack">${account}<section class="panel stack"><h2>Preferences</h2><p>${esc(s.name)} · ${s.theme} · ${s.currency} · ${esc(s.timezone)}</p><p class="muted">Changing time zone keeps scheduled wall times unchanged.</p>${button('Edit preferences',profile)}${button('Reminder settings',()=>reminderOptions(ctx))}</section>
 <section class="panel stack"><h2>Workspace data</h2>${button(ctx.rows.length+' records · See breakdown',()=>ctx.go('Analytics'),'link')}<p>Records and document versions are stored in your private Supabase account. Changes sync when you return and once per minute. Open editors keep your draft until you close them.</p><p class="muted">Backups include document versions and are encrypted locally with your own passphrase. No passphrase is stored or transmitted. Keep the file and passphrase separate.</p>${button('Export encrypted backup',()=>exportBackup(ctx))}${button('Restore backup',()=>restoreDialog(ctx))}${button('Import private profile',()=>profileImportDialog(ctx))}<small>Up to 24 MiB of plaintext or about 32 MiB encrypted, and 1,000 changes. Close other editing sessions before exporting. Restore adds only missing records.</small></section></div>
 <section class="panel"><h2>Overview widgets</h2>${[...order,...widgets.filter(k=>!order.includes(k))].map((k,i)=>`<div class="item"><span class="grow">${esc(k)}</span>${i>0&&i<order.length?button('Move up',()=>{const next=[...order];next.splice(i,1);next.splice(i-1,0,k);return update({widgets:next})},'plain'):''}${button(order.includes(k)?'Hide':'Show',()=>update({widgets:order.includes(k)?order.filter(x=>x!==k):[...order,k]}),'link')}</div>`).join('')}</section></div>`
}
