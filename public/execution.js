import {executionSchemas,isExecutionNote,makeExecutionNote,parseExecutionNote,executionEntries,rankTasks,dailyBudget,weeklyBudget,completionHistory,reminderSchedule,dueReminders,reminderCalendar,shiftDay} from './execution-model.js'
import {makeResearchNote} from './research-model.js'
import {toggleTask} from './planner.js'
import {assertWorkspaceInput} from './input-validation.js'
export {isExecutionNote}
let view='Inbox',cursor=''
const views=['Inbox','Today','Week','Completion history','Weekly review','Reminder rules']
const rowFor=(ctx,id)=>ctx.rows.find(r=>r.id===id)
const recordFor=(ctx,m)=>rowFor(ctx,m.linkedIds[0])
const empty=(ctx,msg)=>`<p class="empty">${ctx.esc(msg)}</p>`
function panel(ctx,title,content){return `<section class="panel stack"><h2>${ctx.esc(title)}</h2>${content}</section>`}
function field(ctx,key,s,value){const e=ctx.esc,label=e(s.label),name=e(key),val=e(value??''),req=s.required?'required':''
 if(s.options)return `<label>${label}<select ${req} name="${name}"><option value="">Choose…</option>${s.options.map(o=>`<option value="${e(o)}" ${value===o?'selected':''}>${e(o)}</option>`).join('')}</select></label>`
 if(s.type==='textarea')return `<label>${label}<textarea ${req} maxlength="${s.max||10000}" name="${name}" rows="4">${val}</textarea></label>`
 return `<label>${label}<input ${req} name="${name}" type="${e(s.type||'text')}" value="${val}" ${s.type==='number'?`min="${s.min??0}" max="${s.max??1440}" step="1"`:'maxlength="250"'}></label>`
}
function dialog(ctx,title,markup,submit,remove){
 const modal=document.createElement('dialog');modal.setAttribute('aria-labelledby','execution-editor-title');modal.style.width='min(670px,94vw)';modal.innerHTML=`<form class="stack"><div class="spread"><h2 id="execution-editor-title">${ctx.esc(title)}</h2><button data-cancel type="button">Cancel</button></div>${markup}<p role="alert" class="error"></p><div class="spread">${remove?'<button type="button" class="danger" data-remove>Delete</button>':'<span></span>'}<button class="primary" type="submit">Save</button></div></form>`;document.body.append(modal)
 const form=modal.querySelector('form'),status=form.querySelector('[role=alert]');let busy=false,dirty=false
 function close(){if(!busy&&(!dirty||confirm('Discard unsaved changes?')))modal.close()}
 modal.onclose=()=>modal.remove();modal.oncancel=e=>{e.preventDefault();close()};form.querySelector('[data-cancel]').onclick=close;form.oninput=()=>{dirty=true}
 form.onsubmit=async e=>{e.preventDefault();if(busy)return;busy=true;const data=new FormData(form);form.inert=true;status.textContent='Saving…';try{await submit(data);modal.close()}catch(err){status.textContent=err.message}finally{busy=false;form.inert=false}}
 if(remove)form.querySelector('[data-remove]').onclick=async()=>{if(busy)return;busy=true;form.inert=true;try{if(await remove())modal.close()}catch(err){status.textContent=err.message}finally{busy=false;form.inert=false}}
 modal.showModal();return {modal,form}
}
function editMetadata(ctx,kind,existing=null,defaults={},fixedLink=null){
 const schema=executionSchemas[kind],m=existing?parseExecutionNote(existing):null
 if(existing&&!m)throw Error('Malformed execution entry.')
 const data={...defaults,...m?.fields},selected=m?.linkedIds[0]||fixedLink?.id||'',e=ctx.esc
 const options=ctx.rows.filter(r=>schema.types.includes(r.type)&&r.id!==existing?.id)
 const title=existing?.title||defaults.title|| (fixedLink?`${kind} · ${fixedLink.title}`:kind==='Inbox'?'':kind+' · '+(data.day||ctx.today))
 const markup=`<label>Title<input name="title" maxlength="250" required value="${e(title.slice(0,250))}"></label>${Object.entries(schema.fields).filter(([key])=>!key.startsWith('acknowledged')).map(([key,s])=>field(ctx,key,s,data[key])).join('')}${schema.max?`<label>Linked workspace record<select name="link" ${schema.min?'required':''}><option value="">None</option>${options.map(r=>`<option value="${e(r.id)}" ${selected===r.id?'selected':''}>${e(r.type)} · ${e(r.title)}</option>`).join('')}</select></label>`:''}${kind==='Inbox'?'<p class="muted">Capture first, convert into a reviewed draft later. Select an existing destination only if you already created it.</p>':kind==='Plan'?'<p class="muted">Planned minutes are a budget, not logged work. Enter actual minutes only after you measure them. Completing a plan records progress but does not automatically finish its task.</p>':kind==='Reminder'?'<p class="muted">Rules create in-app reminders. LifeOS does not send alerts when closed. Export private calendar alarms to use your calendar app separately.</p>':''}`
 return dialog(ctx,(existing?'Edit ':'New ')+kind,markup,async values=>{
  const fields={};for(const [key,s] of Object.entries(schema.fields)){if(key.startsWith('acknowledged')){if(m?.fields[key])fields[key]=m.fields[key];continue}const value=String(values.get(key)??'').trim();if(value)fields[key]=s.type==='number'?Number(value):value}
  const note=makeExecutionNote({kind,title:String(values.get('title')).trim(),fields,linkedIds:values.get('link')?[String(values.get('link'))]:[],projectId:m?.projectId},existing?.id,ctx.rows)
  await ctx.save({...note,date:ctx.today});ctx.toast('Saved')
 },existing?()=>ctx.remove(existing):null)
}
export function editExecutionNote(ctx,row){const m=parseExecutionNote(row);if(!m)return ctx.toast('Malformed execution note. Remove it from the execution inbox if no longer needed.');if(m.kind==='Completion')return ctx.toast('Completion transitions are read-only in the history view.');return editMetadata(ctx,m.kind,row)}
const capture=ctx=>editMetadata(ctx,'Inbox',null,{state:'Unprocessed',createdOn:ctx.today})
function convert(ctx,m,type){
 const original=rowFor(ctx,m.id),e=ctx.esc,base={title:m.title,notes:m.fields.body||''}
 const extra=type==='Task'?[['date',{label:'Due date',type:'date'}],['priority',{label:'Priority',options:['High','Medium','Low'],required:true},'Medium']]:type==='Event'?[['date',{label:'Event date',type:'date',required:true},ctx.today],['time',{label:'Start time',type:'time',required:true},'09:00'],['end',{label:'End time',type:'time',required:true},'10:00']]:type==='Application'?[['organization',{label:'Organization',required:true}],['date',{label:'Deadline',type:'date'}]]:[['stage',{label:'Research stage',options:['Literature review','Proposal','Data','Methodology','Experiments','Evaluation','Manuscript','Submission','Revision'],required:true}],['priority',{label:'Priority',options:['Low','Medium','High'],required:true},'Medium']]
 const markup=`<p>Review the draft before creating a ${e(type)}. Your captured source is retained and linked to the new record.</p><label>Title<input name="title" required maxlength="250" value="${e(base.title)}"></label>${extra.map(([key,s,value])=>field(ctx,key,s,value)).join('')}<label>Notes / deliverable<textarea name="notes" maxlength="10000" rows="6">${e(base.notes)}</textarea></label><label>Project<select name="projectId"><option value="">No project</option>${ctx.rows.filter(r=>r.type==='Project').map(p=>`<option value="${e(p.id)}">${e(p.title)}</option>`).join('')}</select></label>`
 return dialog(ctx,'Review '+type+' draft',markup,async values=>{
  const current=parseExecutionNote(rowFor(ctx,m.id),ctx.rows);if(current?.fields.state!=='Unprocessed')throw Error('Inbox item changed. Reopen it and try again.')
  const title=String(values.get('title')).trim(),notes=String(values.get('notes')).trim(),projectId=String(values.get('projectId')||''),date=String(values.get('date')||'')
  let target
  if(type==='Research task')target=makeResearchNote({kind:'Research task',title,fields:{status:'To do',stage:values.get('stage'),priority:values.get('priority'),deliverable:notes||undefined},linkedIds:[],projectId:projectId||undefined},undefined,ctx.rows)
  else if(type==='Task')target={type,title,notes,projectId,date,priority:values.get('priority'),status:'To do',category:'Task',repeat:'Never'}
  else if(type==='Event')target={type,title,notes,projectId,date,time:values.get('time'),end:values.get('end'),repeat:'Never'}
  else if(type==='Application')target={type,title,notes,projectId,date,organization:String(values.get('organization')).trim(),status:'Saved'}
  else throw Error('Unknown conversion type.')
  if(ctx.commitMixed){
   const id=crypto.randomUUID(),destination={...target,id};assertWorkspaceInput(destination);const inbox=makeExecutionNote({kind:'Inbox',title:m.title,fields:{...current.fields,state:'Converted'},linkedIds:[id],projectId:current.projectId},original.id,[...ctx.rows,destination])
   await ctx.commitMixed([destination,{...inbox,date:ctx.today}]);ctx.toast('Created and linked '+type);return
  }
  const saved=await ctx.save({...target,id:crypto.randomUUID()})
  try{
   await ctx.save({...makeExecutionNote({kind:'Inbox',title:m.title,fields:{...current.fields,state:'Converted'},linkedIds:[saved.id],projectId:current.projectId},original.id,ctx.rows),date:ctx.today})
   ctx.toast('Created and linked '+type)
  }catch{
   ctx.toast('Draft was created, but its inbox link could not be saved. Open the inbox item and link the existing record manually. Do not recreate it.')
  }
 })
}
const noteBtn=(ctx,m)=>ctx.button('Edit',()=>editExecutionNote(ctx,rowFor(ctx,m.id)))
function inbox(ctx){
 const entries=executionEntries(ctx.rows,'Inbox'),unprocessed=entries.filter(m=>m.fields.state==='Unprocessed'),processed=entries.filter(m=>m.fields.state!=='Unprocessed')
 const item=m=>`<article class="item" style="display:block;overflow-wrap:anywhere"><div class="spread"><h3>${ctx.esc(m.title)}</h3><span class="pill">${ctx.esc(m.fields.state)}</span></div><p style="white-space:pre-wrap">${ctx.esc(m.fields.body||'')}</p><p class="muted">Captured ${ctx.esc(m.fields.createdOn)}</p><div class="row">${m.fields.state==='Unprocessed'?['Task','Event','Research task','Application'].map(type=>ctx.button('Convert to '+type,()=>convert(ctx,m,type))).join(''):recordFor(ctx,m)?ctx.button('Open destination',()=>{const r=recordFor(ctx,m);ctx.edit(r.type,r)}):''}${noteBtn(ctx,m)}</div></article>`
 return panel(ctx,'Unified inbox',`<p class="muted">Collect ideas, errands, deadlines and research leads without committing to a plan. Convert selected items into reviewed records.</p>${ctx.button('Capture item',()=>capture(ctx),'primary')}${unprocessed.map(item).join('')||empty(ctx,'No unprocessed captures.')}`)+panel(ctx,'Processed and archived',processed.map(item).join('')||empty(ctx,'No processed items yet.'))
}
function capacityEditor(ctx,day){const existing=executionEntries(ctx.rows,'Capacity').find(m=>m.fields.day===day);return editMetadata(ctx,'Capacity',existing?rowFor(ctx,existing.id):null,{day})}
function budgetCard(ctx,b){return `<article class="item" style="display:block"><div class="spread"><strong>${ctx.esc(b.day)}</strong>${ctx.button(b.capacity===null?'Set capacity':'Edit capacity',()=>capacityEditor(ctx,b.day))}</div><div class="muted">${b.capacity===null?'Capacity not configured':b.capacity+' min capacity'} · ${b.meetings} min calendar commitments · ${b.planned} min planned work</div><div>${b.remaining===null?'Remaining: unknown':b.remaining<0?'Over capacity by '+Math.abs(b.remaining)+' min':'Remaining '+b.remaining+' min'} · ${b.recordedCount?b.actual+' actual min ('+b.recordedCount+' logged entries)':'Actual time not recorded'}</div></article>`}
function planCard(ctx,m){const r=recordFor(ctx,m);return `<div class="item"><div class="grow"><strong>${ctx.esc(r?.title||m.title)}</strong><p class="muted">${ctx.esc(m.fields.state)} · ${m.fields.planned} min planned · ${m.fields.actual===undefined?'Actual not recorded':m.fields.actual+' min actual'}</p></div>${noteBtn(ctx,m)}${r?ctx.button('Open task',()=>ctx.edit('Task',r)):''}</div>`}
async function acknowledge(ctx,entry,clear=false){
 const row=rowFor(ctx,entry.ruleId),m=parseExecutionNote(row,ctx.rows);if(!m||m.kind!=='Reminder')throw Error('Reminder rule changed. Refresh first.')
 const fields={...m.fields};if(clear){delete fields.acknowledgedOn;delete fields.acknowledgedTime}else{fields.acknowledgedOn=entry.day;fields.acknowledgedTime=entry.time}
 await ctx.save({...makeExecutionNote({kind:m.kind,title:m.title,fields,linkedIds:m.linkedIds,projectId:m.projectId},row.id,ctx.rows),date:ctx.today})
}
function daily(ctx){
 const day=cursor||ctx.today,b=dailyBudget(ctx.rows,day),rank=rankTasks(ctx.rows,day)
 const candidate=x=>`<article class="item"><div class="grow"><strong>${ctx.esc(x.task.title)}</strong><p class="muted">${ctx.esc(x.reason)} · Score ${x.score}${x.blocker?' · Blocked by '+ctx.esc(x.blocker):''}</p></div>${ctx.button('Open task',()=>ctx.edit('Task',x.task))}${!x.blocker?ctx.button('Plan time',()=>editMetadata(ctx,'Plan',null,{day,state:'Planned'},x.task)):''}${!x.blocker?ctx.button('Complete task',()=>toggleTask(ctx,x.task)):''}</article>`
 const rules=reminderSchedule(ctx.rows,day,1),now=new Date().toLocaleTimeString('en-GB',{timeZone:ctx.settings?.timezone||'UTC',hour:'2-digit',minute:'2-digit'});let due=[]
 try{if(day===ctx.today)due=dueReminders(ctx.rows,{day,time:now,quietStart:ctx.settings?.options?.start||'',quietEnd:ctx.settings?.options?.end||''})}catch{/* Invalid preferences never trigger alerts. */}
 return panel(ctx,'Day plan',`<div class="row">${ctx.button('Previous day',()=>{cursor=shiftDay(day,-1);ctx.refresh()})}${ctx.button('Today',()=>{cursor=ctx.today;ctx.refresh()})}${ctx.button('Next day',()=>{cursor=shiftDay(day,1);ctx.refresh()})}</div>${budgetCard(ctx,b)}<p class="muted">Capacity means work minutes before scheduled meetings. Overlapping calendar events count once. Set realistic capacity for each day.</p>${b.entries.map(m=>planCard(ctx,m)).join('')||empty(ctx,'No planned time blocks. Choose a ready task below.')} `)+panel(ctx,'Recommended ready tasks',rank.ready.map(candidate).join('')||empty(ctx,'No ready tasks.'))+panel(ctx,'Blocked work',rank.blocked.map(candidate).join('')||empty(ctx,'No blocked tasks.'))+panel(ctx,'In-app reminder schedule',rules.map(r=>`<div class="item"><span class="grow">${ctx.esc(r.title)} · ${r.time}</span><span class="pill">${r.acknowledged?'Acknowledged':due.some(x=>x.key===r.key)?'Due now':'Scheduled'}</span>${day===ctx.today&&(r.acknowledged||due.some(x=>x.key===r.key))?ctx.button(r.acknowledged?'Restore':'Acknowledge',()=>acknowledge(ctx,r,r.acknowledged)):''}</div>`).join('')||empty(ctx,'No reminder rules for this date.'))
}
function week(ctx){const start=cursor||ctx.today,b=weeklyBudget(ctx.rows,start);return panel(ctx,'Seven-day time budget',`<div class="row">${ctx.button('Previous week',()=>{cursor=shiftDay(start,-7);ctx.refresh()})}${ctx.button('This week',()=>{cursor=ctx.today;ctx.refresh()})}${ctx.button('Next week',()=>{cursor=shiftDay(start,7);ctx.refresh()})}</div><p class="muted">Capacity is known for ${b.filter(x=>x.capacity!==null).length}/7 days. Plan minutes exclude deferred entries. Actual totals reflect only entered measurements.</p>${b.map(v=>budgetCard(ctx,v)).join('')}`)}
function history(ctx){const start=shiftDay(ctx.today,-29),h=completionHistory(ctx.rows,start,ctx.today);return panel(ctx,'Plan completion history · last 30 days',h.completed.map(m=>`<div class="item"><div class="grow">${ctx.esc(m.title)}<p class="muted">Completed ${ctx.esc(m.fields.completedOn)} · ${m.fields.planned} min planned · ${m.fields.actual===undefined?'Actual unknown':m.fields.actual+' min actual'}</p></div>${noteBtn(ctx,m)}</div>`).join('')||empty(ctx,'No completed plan entries.'))+panel(ctx,'Task status completion history',h.transitions.map(m=>`<div class="item"><span class="grow">${ctx.esc(m.title)}</span><span>${ctx.esc(m.fields.day)}${m.fields.timestamp?' · '+ctx.esc(m.fields.timestamp):''}${m.fields.occurrenceDueOn?' · occurrence due '+ctx.esc(m.fields.occurrenceDueOn):''}</span> ${ctx.button('Delete history entry',()=>ctx.remove(rowFor(ctx,m.id)),'danger')}</div>`).join('')||empty(ctx,'No task completion transitions recorded.'))+panel(ctx,'Recurring task completion dates',h.recurring.map(r=>`<div class="item"><span class="grow">${ctx.esc(r.title)}</span>${ctx.esc(r.day)}</div>`).join('')||empty(ctx,'No recurring task completions recorded.'))}
function review(ctx){const reviews=executionEntries(ctx.rows,'Review').sort((a,b)=>b.fields.day.localeCompare(a.fields.day));return panel(ctx,'Reflection and review',`${ctx.button('New daily review',()=>editMetadata(ctx,'Review',null,{day:ctx.today,period:'Daily'}),'primary')}${ctx.button('New weekly review',()=>editMetadata(ctx,'Review',null,{day:ctx.today,period:'Weekly'}))}${reviews.map(m=>`<article class="item" style="display:block"><h3>${ctx.esc(m.title)}</h3><p class="muted">${ctx.esc(m.fields.period)} · ${m.fields.day}</p>${['wins','blockers','next'].map(k=>m.fields[k]?`<p><strong>${ctx.esc(executionSchemas.Review.fields[k].label)}</strong><br>${ctx.esc(m.fields[k])}</p>`:'').join('')}${noteBtn(ctx,m)}</article>`).join('')||empty(ctx,'No reflection records yet.')}`)}
function exportAlarms(ctx){if(!confirm('Download a 30-day calendar snapshot with generic reminder labels and scheduled times? Import it into an authorized calendar app to receive alarms while LifeOS is closed. Calendar behavior and reimports depend on that app.'))return;const contents=reminderCalendar(ctx.rows,ctx.today,ctx.settings?.timezone||'UTC'),a=document.createElement('a'),url=URL.createObjectURL(new Blob([contents],{type:'text/calendar;charset=utf-8'}));a.href=url;a.download='lifeos-reminders.ics';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000)}
function reminderView(ctx){const rules=executionEntries(ctx.rows,'Reminder');return panel(ctx,'Reminder rules',`<p>Rules are visible in-app. They do not send closed-app notifications. A 30-day private calendar alarm snapshot is optional; it contains generic labels but reveals scheduled dates and times. Calendar alarms do not automatically enforce LifeOS quiet hours or sync changes.</p><div class="row">${ctx.button('New reminder rule',()=>editMetadata(ctx,'Reminder',null,{day:ctx.today,time:'09:00',repeat:'Never',enabled:'Yes'}),'primary')}${ctx.button('Export calendar alarms',()=>exportAlarms(ctx))}${ctx.button('In-app reminder settings',()=>ctx.go('Notifications'))}</div>${rules.map(m=>`<article class="item"><div class="grow"><strong>${ctx.esc(m.title)}</strong><p class="muted">${ctx.esc([m.fields.enabled,m.fields.day,m.fields.time,m.fields.repeat,recordFor(ctx,m)?.title].filter(Boolean).join(' · '))}</p></div>${noteBtn(ctx,m)}</article>`).join('')||empty(ctx,'No reminder rules. Add one for an existing record.')}`)}
export function executionPanel(ctx){
 const invalid=ctx.rows.filter(r=>isExecutionNote(r)&&!parseExecutionNote(r,ctx.rows))
 const nav=`<nav class="row" aria-label="Personal execution sections">${views.map(v=>ctx.button(v,()=>{view=v;cursor='';ctx.refresh()},v===view?'primary':'')).join('')}</nav>`
 const content={Inbox:inbox,Today:daily,Week:week,'Completion history':history,'Weekly review':review,'Reminder rules':reminderView}[view](ctx)
 return `<div class="stack"><section class="panel stack"><h2>Personal Execution Engine</h2><p class="muted">Capture, prioritize, schedule, review and track time privately.</p>${nav}</section>${content}${invalid.length?panel(ctx,'Invalid or stale execution records',invalid.map(r=>`<div class="item"><strong class="grow">${ctx.esc(r.title)}</strong>${parseExecutionNote(r)&&parseExecutionNote(r).kind!=='Completion'?ctx.button('Repair',()=>editExecutionNote(ctx,r)):''}${ctx.button('Remove',()=>ctx.remove(r),'danger')}</div>`).join('')):''}</div>`
}
