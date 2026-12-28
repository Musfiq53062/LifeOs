import {changePassword} from './store.js'
import {focusPanel} from './focus.js'
import {profileImportDialog} from './profile-import.js'
import {restoreDialog,exportBackup} from './backup.js'
import {reminderOptions,reminderList,weeklyReview,budgetLine} from './routines.js'
import {agenda,conflicts,toggleTask} from './planner.js'
import {academicSummary} from './study.js'
import {portfolioSummary} from './research-model.js'
import {money,summarize} from './finance.js'

const closedDeadlineStatuses={
 Task:['Done'], Project:['Completed'], Assessment:['Submitted','Graded'],
 Paper:['Submitted','Accepted','Published','Rejected'],
 Application:['Applied','Interview','Offer','Accepted','Rejected','Withdrawn']
}
export function openDeadline(row){
 return Boolean(row.date && Object.hasOwn(closedDeadlineStatuses,row.type) &&
   !closedDeadlineStatuses[row.type].includes(row.status))
}

const widgets=['Focus','Tasks','Calendar','Projects','Finance','Deadlines','Academics','Research']
export function overview(ctx){
 const {page,rows,today,button,edit,esc,go,settings}=ctx
 const of=type=>rows.filter(r=>r.type===type)
 const tasks=of('Task'), done=tasks.filter(t=>t.status==='Done')
 const events=agenda(rows,today), overlaps=conflicts(events)
 const dated=rows.filter(openDeadline).sort((a,b)=>a.date.localeCompare(b.date))
 const queue=dated.filter(r=>r.type==='Task'&&r.date<=today)
 const upcoming=dated.filter(r=>!queue.includes(r))
 const todayTasks=tasks.filter(t=>t.date===today)
 const finished=todayTasks.filter(t=>t.status==='Done').length
 const pct=todayTasks.length?Math.round(100*finished/todayTasks.length):0
 const {currency}=settings
 const report=summarize(rows,today.slice(0,7),currency)
 const study=academicSummary(of('Course'))
 const research=portfolioSummary(rows)
 const empty=label=>`<div class="empty">${label}</div>`
 const item=(r,detail='')=>`<div class="item">${r.type==='Task'?ctx.action(r.status==='Done'?'✓':'○',()=>toggleTask(ctx,r),'plain accent','Toggle '+r.title):''}<div class="grow">${button(r.title,()=>edit(r.type,r),'plain')}<div class="muted small">${esc(detail)}</div></div>${r.priority?`<span class="pill">${esc(r.priority)}</span>`:''}</div>`
 const eventList=events.map(r=>item(r,r.time+' – '+r.end+(overlaps.has(r.id)?' · Conflict':''))).join('')
 const due=list=>list.map(r=>item(r,r.type+' · '+(r.date<today?'Overdue · ':'')+r.date)).join('')
 function panel(name,body,dest=name){
   return `<section class="panel"><div class="spread"><h2>${name}</h2>${button('View all →',()=>go(dest),'link')}</div>${body}</section>`
 }
 if(page==='Notifications')return reminderList(ctx,dated)
 const stats=[
  ['Completed tasks',done.length+' / '+tasks.length,'All tasks currently marked Done'],
  ['Time logged',tasks.reduce((n,t)=>n+Number(t.minutes||0),0)+' min','Total minutes recorded on tasks'],
  ['CGPA',study.cgpa?.toFixed(2)??'—',study.gradedCredits+' graded credits · weighted by credits on one scale'],
  ['Accepted papers',research.acceptedCount,'Verified portfolio only'],
  ['Published papers',research.publishedPaperCount,'Publication source evidence only'],
  ['Published datasets',research.datasetCount,'Verified publication evidence only'],
  ['Monthly net',money(report.net,currency),'Income less expenses · transfers excluded'],
  ['Active projects',of('Project').filter(p=>p.status==='Active').length,'Projects marked Active']
 ]
 if(page==='Analytics')return weeklyReview(ctx)+`<div class="grid">${stats.map(([name,value,info])=>`<section class="panel"><h2>${name}</h2><div class="metric">${esc(value)}</div><p class="muted">${info}</p></section>`).join('')}</div>`
 const cards={
 Focus:focusPanel(ctx,true),
 Tasks:panel('Task queue',due(queue.slice(0,6))||empty('No outstanding tasks due today.')+button('＋ Plan a task',()=>edit('Task',{date:today}),'link'),'Tasks'),
 Calendar:panel('Today’s agenda',eventList||empty('No events scheduled.')+button('＋ Schedule an event',()=>edit('Event'),'link'),'Calendar'),
 Projects:panel('Active projects',of('Project').filter(p=>p.status==='Active').slice(0,4).map(p=>item(p,p.category)).join('')||empty('No active projects.')),
 Finance:panel('This month',`<div class="metric">${money(report.net,currency)}</div><small>Net · ${money(report.expense,currency)} spent</small><p>${esc(budgetLine(rows,report,currency,today.slice(0,7)))}</p>`,'Finance'),
 Deadlines:panel('Other deadlines',due(upcoming.slice(0,5))||empty('No other deadlines.'),'Notifications'),
 Academics:panel('Academics',`<div class="metric">${study.cgpa?.toFixed(2)??'—'} CGPA</div><small>${study.gradedCredits} graded credits</small>`),
 Research:panel('Research',`<div class="grid"><div><span class="muted">Accepted papers</span><div class="metric">${research.acceptedCount}</div></div><div><span class="muted">Published datasets</span><div class="metric">${research.datasetCount}</div></div></div><small>Verified portfolio only; working records are kept separately.</small>`)
 }
 const order=settings.widgets||widgets
 return `<div class="panel hero spread"><div class="stack grow"><div><div class="overline">Daily progress</div><div class="metric">${todayTasks.length?finished+' of '+todayTasks.length+' tasks complete':'Plan your day'}</div><p class="muted">${events.length} scheduled · ${dated.filter(r=>r.date<today).length} overdue · ${esc(settings.timezone)}</p></div>
 <div class="row">${button('＋ Add task',()=>edit('Task',{date:today}),'primary')}${button('Write a note',()=>edit('Note'))}</div></div><div class="ring" style="--pct:${pct}%"><b>${pct}%</b></div></div>
 <div class="overview">${[0,1].map(i=>`<div class="stack">${order.filter((_,j)=>j%2===i).map(k=>cards[k]).join('')}</div>`).join('')}</div>`
}

export function preferences(ctx){
 const {settings:s,button,save,esc}=ctx
 const order=s.widgets||widgets
 const update=patch=>save({...s,type:'Preferences',title:'Preferences',...patch})
 function profile(){
  ctx.form('Preferences',{...s,title:s.name||'My workspace'},[
   {key:'theme',label:'Appearance',type:'select',options:['Dark','Light','System']},
   {key:'currency',label:'Currency',type:'select',options:['BDT','USD','EUR','GBP','INR','CAD','AUD','SGD','JPY','KWD']},
   {key:'timezone',label:'Time zone',type:'select',options:['UTC',...Intl.supportedValuesOf('timeZone')]}
  ],{noNotes:true,noDelete:true,titleLabel:'Display name',submit:r=>update({...r,name:r.title})})
 }
 return `<div class="grid"><div class="stack"><section class="panel stack"><h2>Preferences</h2><p>${esc(s.name)} · ${s.theme} · ${s.currency} · ${esc(s.timezone)}</p><p class="muted">Changing time zone keeps scheduled wall times unchanged.</p>${button('Edit preferences',profile)}${button('Change password',changePassword)}${button('Reminder settings',()=>reminderOptions(ctx))}</section>
 <section class="panel stack"><h2>Workspace data</h2><p>Records and document versions are stored in your private Supabase account. Changes sync when you return and once per minute. Open editors keep your draft until you close them.</p><p class="muted">Backups include document versions and are encrypted locally with your own passphrase. No passphrase is stored or transmitted. Keep the file and passphrase separate.</p>${button('Export encrypted backup',()=>exportBackup(ctx))}${button('Restore backup',()=>restoreDialog(ctx))}${button('Import private profile',()=>profileImportDialog(ctx))}<small>Up to 24 MiB of plaintext or about 32 MiB encrypted, and 1,000 changes. Close other editing sessions before exporting. Restore adds only missing records.</small></section></div>
 <section class="panel"><h2>Overview widgets</h2>${[...order,...widgets.filter(k=>!order.includes(k))].map((k,i)=>`<div class="item"><span class="grow">${k}</span>${i>0&&i<order.length?button('Move up',()=>{const next=[...order];next.splice(i,1);next.splice(i-1,0,k);return update({widgets:next})},'plain'):''}${button(order.includes(k)?'Hide':'Show',()=>update({widgets:order.includes(k)?order.filter(x=>x!==k):[...order,k]}),'link')}</div>`).join('')}</section></div>`
}
