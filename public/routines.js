import {agenda} from './planner.js'
import {portfolioSummary} from './research-model.js'
import {summarize,minor,money} from './finance.js'
import {offset,completedOn} from './insights.js'
export {offset}
const terminal=['Rejected','Withdrawn','Accepted']
export function reminders(ctx,deadlines){
 const {rows,today}=ctx
 const entries=deadlines.map(r=>({record:r,day:r.date,label:r.type}))
 for(const r of rows){
   if(r.type==='Application'&&!terminal.includes(r.status)){
     if(r.interview&&r.interview>=today&&!rows.some(e=>e.type==='Event'&&e.date===r.interview&&r.id&&e.applicationId===r.id))entries.push({record:r,day:r.interview,label:'Interview'})
     if(r.followup&&!rows.some(t=>t.type==='Task'&&t.date===r.followup&&r.id&&t.applicationId===r.id))entries.push({record:r,day:r.followup,label:'Follow-up'})
   }
   if(r.type==='SavingsGoal'&&r.date)entries.push({record:r,day:r.date,label:'Savings goal'})
   if(r.type==='Subscription'&&!rows.some(x=>!x.voidedAt&&x.subscription===r.id&&x.date?.startsWith(today.slice(0,7))))
     entries.push({record:r,day:today.slice(0,7)+'-01',label:'Monthly review'})
 }
 for(let i=0;i<7;i++){
   const day=offset(today,i)
   for(const r of agenda(rows,day))entries.push({record:r,day,label:'Event',time:r.time})
 }
 return entries.map(item=>({...item,key:[item.record.id,item.day,item.label,item.time].join('|')}))
   .sort((a,b)=>(a.day+(a.time||'')).localeCompare(b.day+(b.time||'')))
}
export function optionsFor(ctx,patch){
 const {settings}=ctx
 return ctx.save({...settings,type:'Preferences',title:settings.title||'Preferences',options:{...settings.options,...patch}})
}
export function quiet(time,start,end){
 if(!start||!end||start===end)return false
 return start<end ? start<=time&&time<end : start<=time||time<end
}
export function reminderOptions(ctx){
 const modal=document.querySelector('#modal')
 const opt=ctx.settings.options||{}
 modal.innerHTML=`<form class="stack"><div class="spread"><h2>Reminders</h2><button type="button">Cancel</button></div>
 <p>In-app reminders always stay in your inbox. Optional browser alerts work only while LifeOS is open. They never include record titles.</p>
 <label class="row"><input type="checkbox" name="alerts" ${opt.alerts?'checked':''}>Show a daily reminder on this device</label>
 <div class="grid"><label>Quiet hours start<input type="time" name="start" value="${ctx.esc(opt.start)}"></label><label>Quiet hours end<input type="time" name="end" value="${ctx.esc(opt.end)}"></label></div>
 <small>Times follow ${ctx.esc(ctx.settings.timezone)}. Leave both blank to disable quiet hours.</small><p role="status"></p><button class="primary">Save preferences</button></form>`
 const form=modal.querySelector('form')
 form.querySelector('button').onclick=()=>modal.close()
 form.onsubmit=async e=>{
  e.preventDefault()
  const alerts=form.elements.alerts.checked,start=form.elements.start.value,end=form.elements.end.value
  const submit=form.querySelector('.primary')
  submit.disabled=true
  try{
   if(!!start!==!!end)throw Error('Set both times or clear both.')
   if(alerts&&(!('Notification' in window)||await Notification.requestPermission()!=='granted'))throw Error('Browser alerts unavailable. Allow notifications or turn off this option.')
   await optionsFor(ctx,{alerts,start,end})
   modal.close()
  }catch(err){form.querySelector('[role=status]').textContent=err.message}
  finally{submit.disabled=false}
 }
 modal.showModal()
}
export function reminderList(ctx,deadlines){
 const items=reminders(ctx,deadlines),options=ctx.settings.options||{}
 const read=Array.isArray(options.read)?options.read:[]
 const display=({key,record,label,day,time})=>{
  const done=read.includes(key)
  const timing=day===ctx.today?'Today':day
  return `<div class="item"><div class="grow">${ctx.button(record.title,()=>ctx.edit(record.type,record),'plain')}<div class="small ${day<ctx.today&&!done?'danger':'muted'}">${ctx.esc([label,timing,time].filter(Boolean).join(' · '))}</div></div>
   ${ctx.button(done?'Restore':'Dismiss',()=>optionsFor(ctx,{read:done?read.filter(k=>k!==key):[key,...read].slice(0,300)}),'link')}</div>`
 }
 const unread=items.filter(item=>!read.includes(item.key))
 const past=items.filter(item=>read.includes(item.key))
 return `<div class="stack"><div class="spread"><p class="muted">Open deadlines and the next seven days of events</p>${ctx.button('Reminder settings',()=>reminderOptions(ctx))}</div>
 <section class="panel"><h2>Inbox · ${unread.length}</h2>${unread.map(display).join('')||'<p class="empty">You’re caught up.</p>'}</section>
 <details class="panel"><summary>Dismissed · ${past.length}</summary>${past.map(display).join('')}</details></div>`
}
export function dailyAlert(ctx,deadlines){
 const opt=ctx.settings.options||{}
 if(!opt.alerts||globalThis.Notification?.permission!=='granted'||opt.lastAlert===ctx.today||document.hidden||document.querySelector('dialog[open]'))return
 const time=new Date().toLocaleTimeString('en-GB',{timeZone:ctx.settings.timezone,hour:'2-digit',minute:'2-digit'})
 if(quiet(time,opt.start,opt.end))return
 const due=reminders(ctx,deadlines).filter(i=>i.day<=ctx.today&&!opt.read?.includes(i.key))
 if(!due.length)return
 const alert=new Notification('LifeOS',{body:'Your daily reminders are ready.',tag:'lifeos-review'})
 alert.onclick=()=>{window.focus();ctx.go('Notifications');alert.close()}
 return optionsFor(ctx,{lastAlert:ctx.today})
}

export function weeklyReview(ctx){
 const {rows,today,esc,button,settings}=ctx
 const tasks=rows.filter(r=>r.type==='Task')
 const habits=tasks.filter(r=>r.category==='Habit')
 const dates=Array.from({length:7},(_,i)=>offset(today,i-6))
 const dayCounts=dates.map(d=>tasks.reduce((n,r)=>n+Number(completedOn(r,d)),0))
 const groups=rows.filter(r=>r.type==='Project')
 const goals=tasks.filter(t=>t.category==='Goal')
 const reports=Array.from({length:3},(_,i)=>{
  const d=new Date(today.slice(0,7)+'-01')
  d.setUTCMonth(d.getUTCMonth()-i)
  const month=d.toISOString().slice(0,7)
  const {income,expense,net}=summarize(rows,month,settings.currency)
  const fmt=n=>money(n,settings.currency)
  return `<div class="item"><strong class="grow">${month}</strong><div>${esc(fmt(net))}<br><small>${esc(fmt(income))} in · ${esc(fmt(expense))} out</small></div></div>`
 })
 const verified=portfolioSummary(rows)
 const pipeline=new Map([['Verified accepted papers',verified.acceptedCount],['Verified published papers',verified.publishedPaperCount],['Verified published datasets',verified.datasetCount]])
 return `<div class="grid">
 <section class="panel stack"><h2>Weekly review</h2><small>Completed tasks by due date, including recurring tasks. Undated tasks are excluded.</small>
 <div class="weekplot">${dates.map((d,i)=>`<div><b>${dayCounts[i]}</b><div style="height:${4+65*dayCounts[i]/Math.max(1,...dayCounts)}px"></div><small>${d.slice(5)}</small></div>`).join('')}</div>
 ${habits.map(h=>`<div class="spread">${button(h.title,()=>ctx.edit('Task',h),'plain')}<span>${dates.filter(d=>completedOn(h,d)).length} days</span></div>`).join('')||'No habits tracked yet.'}
 ${button('Plan next week',()=>ctx.edit('Task',{date:offset(today,7)}),'link')}</section>
 <section class="panel"><h2>Projects and goals</h2><small>${goals.filter(r=>r.status==='Done').length} of ${goals.length} goals complete</small>
 ${groups.map(p=>{const work=tasks.filter(t=>t.projectId===p.id);return `<div class="item"><div class="grow">${button(p.title,()=>ctx.edit('Project',p),'plain')}</div><small>${work.filter(t=>t.status==='Done').length}/${work.length} tasks · ${work.reduce((s,t)=>s+Number(t.minutes||0),0)} min</small></div>`}).join('')||'<p class="empty">No projects yet.</p>'}</section>
 <section class="panel"><h2>Research pipeline</h2>${[...pipeline].map(([k,n])=>`<div class="spread item">${esc(k)}<b>${n}</b></div>`).join('')||'<p class="empty">No papers yet.</p>'}${button('Open research',()=>ctx.go('Research'),'link')}</section>
 <section class="panel"><h2>Net cash flow</h2>${reports.join('')}${button('Review ledger',()=>ctx.go('Finance'),'link')}</section></div>`
}
export function budgetLine(rows,report,currency,month){
 const budgets=rows.filter(r=>r.type==='Budget'&&r.currency===currency&&r.date.startsWith(month))
 const target=budgets.reduce((sum,b)=>sum+minor(b.amount,currency),0n)
 const used=budgets.reduce((sum,b)=>sum+(report.byCategory.get(b.category.trim().toLowerCase())||0n),0n)
 return budgets.length?money(used,currency)+' of '+money(target,currency)+' in budgeted categories':''
}
