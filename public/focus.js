import {parseResearchNote} from './research-model.js'
// A cross-area command center, derived solely from the signed-in workspace.
const activeApplications=new Set(['Saved','Applied','Interview','Offer'])
const openPapers=new Set(['Idea','Draft','Reading','Reviewed','Submitted'])
const priority={High:0,Medium:1,Low:2}
const day=(date,offset)=>new Date(Date.parse(date)+offset*86400000).toISOString().slice(0,10)
const validDate=value=>typeof value==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(value)&&Number.isFinite(Date.parse(value))
const isDone=r=>r?.status==='Done'
const taskOrder=(a,b)=>(a.date||'9999').localeCompare(b.date||'9999')||(priority[a.priority]??3)-(priority[b.priority]??3)||a.title.localeCompare(b.title)

// Free-form results notes (including 'pending' or 'verified') never establish a completed empirical run.
export function experimentLifecycle(rows){
 const metadata=rows.map(r=>({record:r,parsed:parseResearchNote(r,rows)})).filter(x=>x.parsed)
 return new Map(rows.filter(r=>r.type==='Experiment').map(experiment=>{
  const related=metadata.filter(x=>x.parsed.linkedIds.includes(experiment.id)),runs=related.filter(x=>x.parsed.kind==='Experiment run').sort((a,b)=>String(b.record.updatedAt||b.parsed.fields.endedOn||b.parsed.fields.startedOn||'').localeCompare(String(a.record.updatedAt||a.parsed.fields.endedOn||a.parsed.fields.startedOn||'')))
  const latest=runs[0]?.parsed.fields
  if(!latest)return [experiment.id,'Lifecycle not recorded']
  if(latest.status!=='Completed')return [experiment.id,latest.status+' · '+latest.scope]
  const hasResult=related.some(x=>x.parsed.kind==='Result'&&x.parsed.fields.status==='Verified'&&x.parsed.fields.scope===latest.scope)
  return [experiment.id,hasResult?'Evidence recorded':'Completed run · result evidence pending']
 }))
}
export function focusSummary(rows,today){
 const byId=new Map(rows.map(r=>[r.id,r]))
 const open=rows.filter(r=>r.type==='Task'&&!isDone(r))
 const ready=open.filter(r=>!r.dependencyId||isDone(byId.get(r.dependencyId))).sort(taskOrder)
 const blocked=open.filter(r=>r.dependencyId&&!isDone(byId.get(r.dependencyId))).sort(taskOrder)
 const horizon=day(today,14), deadline=[]
 function add(r,date,label){
  if(validDate(date)&&date<=horizon)deadline.push({record:r,date,label,blocked:r.type==='Task'&&blocked.includes(r)})
 }
 for(const r of rows){
  if(r.type==='Task'&&!isDone(r))add(r,r.date,'Task')
  if(r.type==='Assessment'&&!['Submitted','Graded'].includes(r.status))add(r,r.date,'Assessment')
  if(r.type==='Project'&&['Active','Planned'].includes(r.status))add(r,r.date,'Project target')
  if(r.type==='Paper'&&['Idea','Draft','Reading','Reviewed'].includes(r.status))add(r,r.date,'Submission')
  if(r.type==='Application'&&activeApplications.has(r.status)){
   if(r.status==='Saved')add(r,r.date,'Application deadline')
   if(r.interview&&r.interview>=today)add(r,r.interview,'Interview')
   add(r,r.followup,'Career follow-up')
  }
 }
 deadline.sort((a,b)=>a.date.localeCompare(b.date)||(priority[a.record.priority]??3)-(priority[b.record.priority]??3)||a.record.title.localeCompare(b.record.title))
 const projects=rows.filter(r=>r.type==='Project'&&r.status==='Active').map(record=>{
  const tasks=rows.filter(t=>t.type==='Task'&&t.projectId===record.id)
  return {record,done:tasks.filter(isDone).length,total:tasks.length,next:ready.find(t=>t.projectId===record.id),blocked:blocked.filter(t=>t.projectId===record.id).length}
 }).sort((a,b)=>(a.next?0:1)-(b.next?0:1)||a.record.title.localeCompare(b.record.title))
 const papers=rows.filter(r=>r.type==='Paper'&&openPapers.has(r.status))
 const lifecycle=experimentLifecycle(rows)
 const experiments=rows.filter(r=>r.type==='Experiment'&&lifecycle.get(r.id)!=='Evidence recorded')
 const applications=rows.filter(r=>r.type==='Application'&&activeApplications.has(r.status))
 const assessments=rows.filter(r=>r.type==='Assessment'&&!['Submitted','Graded'].includes(r.status)).sort(taskOrder)
 return {deadline,ready,blocked,projects,papers,experiments,lifecycle,applications,assessments}
}

export function focusPanel(ctx,compact=false){
 const s=focusSummary(ctx.rows,ctx.today),{esc,button,edit,go}=ctx
 const empty=text=>'<p class="empty">'+esc(text)+'</p>'
 const row=(r,description)=>`<div class="item"><div class="grow" style="min-width:0;overflow-wrap:anywhere">${button(r.title,()=>edit(r.type,r),'plain')}<div class="muted small">${esc(description)}</div></div></div>`
 const deadline=s.deadline.slice(0,compact?4:12).map(({record,date,label,blocked})=>row(record,[label,date===ctx.today?'Today':date,date<ctx.today?'Overdue':'',blocked?'Blocked by dependency':''].filter(Boolean).join(' · '))).join('')
 if(compact)return `<section class="panel"><div class="spread"><h2>Private focus</h2>${button('Open focus →',()=>go('Focus'),'link')}</div><p class="muted small">${s.ready.length} ready · ${s.blocked.length} blocked · ${s.deadline.filter(d=>d.date<=ctx.today).length} due or overdue</p>${deadline||empty('No deadlines in the next 14 days.')}</section>`
 const projectList=s.projects.map(({record,done,total,next,blocked})=>`<div class="item"><div class="grow">${button(record.title,()=>edit('Project',record),'plain')}<div class="muted small">${done}/${total} tasks complete · ${blocked} blocked</div>${next?button('Next: '+next.title,()=>edit('Task',next),'link'):button('+ Plan next task',()=>edit('Task',{projectId:record.id}),'link')}</div></div>`).join('')
 const panel=(name,body,page,action)=>`<section class="panel stack"><div class="spread"><h2>${name}</h2>${button(action||'Open →',()=>go(page),'link')}</div>${body}</section>`
 return `<section class="panel hero"><h2>Research, career and study in one place</h2><p class="muted">A private view of your saved work. Recommendations reflect records you maintain; no data is sent to an external AI.</p><div class="grid"><div><strong class="metric">${s.deadline.filter(d=>d.date<=ctx.today).length}</strong><div class="small">Due or overdue</div></div><div><strong class="metric">${s.ready.length}</strong><div class="small">Ready tasks</div></div><div><strong class="metric">${s.blocked.length}</strong><div class="small">Blocked tasks</div></div></div></section>
 <div class="overview"><div class="stack">
 ${panel('Next 14 days',deadline||empty('No upcoming deadlines. Add one from Tasks or your other workspaces.'),'Notifications')}
 ${panel('Ready to work',s.ready.slice(0,10).map(r=>row(r,[r.priority,r.date||'No due date'].filter(Boolean).join(' · '))).join('')||empty('No ready tasks.'),'Tasks')}
 ${panel('Blocked tasks',s.blocked.slice(0,8).map(r=>row(r,'Waiting for dependency')).join('')||empty('No blocked tasks.'),'Tasks')}
 ${panel('Active projects',projectList||empty('Mark a project Active to track its next action.'),'Projects')}
 </div><div class="stack">
 ${panel('Research pipeline',s.papers.slice(0,8).map(r=>row(r,'Paper · '+r.status)).join('')+s.experiments.slice(0,6).map(r=>row(r,'Experiment · '+s.lifecycle.get(r.id))).join('')||empty('No unfinished research records.'),'Research')}
 ${panel('Career opportunities',s.applications.slice(0,8).map(r=>row(r,[r.organization,r.status,r.followup?'Follow-up '+r.followup:''].filter(Boolean).join(' · '))).join('')||empty('No active applications.'),'Career')}
 ${panel('Academic assessments',s.assessments.slice(0,8).map(r=>row(r,[r.kind,r.status,r.date].filter(Boolean).join(' · '))).join('')||empty('No upcoming assessments.'),'Academics')}
 </div></div>`
}
