import {manage} from './access.js'
import {isAdminMember,visitorView} from './visitor.js'
let member, unlocked=false,updates, rechecking=false,refreshDue=false,locked=false
const editable=()=>!document.querySelector('dialog[open], #canvas input:focus, #canvas textarea:focus, #canvas select:focus')&&!db.busy()
const broadcast=kind=>updates?.postMessage({kind})
const syncState=(label,warning=false)=>{
 const element=document.getElementById('sync-state')
 if(element){element.textContent=label;element.classList.toggle('danger',warning)}
}
function lockPrivate(){
 if(locked)return
 locked=true;unlocked=false;refreshDue=false
 ctx.rows=[]
 updates?.close()
 db.clearSession()
 // Clear private contents, including open dialogs and file previews, before the reload.
 document.body.replaceChildren()
 history.replaceState(null,'','#public')
 location.reload()
}
async function recheck(force=false){
 if(!unlocked||rechecking||document.hidden)return
 rechecking=true
 try{
  const current=await db.membership()
  if(!isAdminMember(current)){
    lockPrivate()
    return
  }
  if(force||refreshDue||await db.changed()){
    if(!editable()){refreshDue=true;syncState('Updates pending');return}
    const rows=await db.list(editable)
    if(!unlocked)return
    if(!rows){refreshDue=true;return}
    refreshDue=false
    ctx.rows=rows.sort((a,b)=>b.updatedAt.localeCompare(a.updatedAt))
    refresh()
  }else if(ctx.today!==new Date().toLocaleDateString('sv-SE',{timeZone:ctx.settings.timezone}))refresh()
  syncState('Up to date')
  if(editable())await Promise.resolve().then(async()=>{const displayed=await execution.alertDueRules(ctx);if(!displayed&&editable())await dailyAlert(ctx,ctx.rows.filter(openDeadline))}).catch(()=>{})
 }catch(error){
  if(error instanceof db.WorkspaceAccessError&&error.current)lockPrivate()
  else if(unlocked)syncState('Sync paused · Retry',true)
 }
 finally{rechecking=false}
}
function completionNotes(values){
 const notes=[]
 for(const row of values){const previous=ctx.rows.find(r=>r.id===row.id),note=completionNoteForTask(previous,row,ctx.today)
  if(note)notes.push({...note,id:crypto.randomUUID()})}
 return notes
}
// Atomically create linked records and update existing ones with their current
// revisions using the existing all-or-nothing private database RPC.
async function commitMixed(input){
 if(!unlocked)throw Error('Administrator session closed.')
 if(!Array.isArray(input)||input.length<1||input.length>1000)throw Error('Select 1–1,000 changes.')
 const ids=new Set(),values=input.map(row=>{
  if(!uuid.test(row.id)||ids.has(row.id.toLowerCase())||row.type==='Document'||row.attachment)throw Error('Invalid or duplicate atomic record.')
  ids.add(row.id.toLowerCase());const old=ctx.rows.find(r=>r.id===row.id)
  if(old&&(old.type!==row.type||!db.revisionOf(row.id)))throw Error('Reload the existing record before editing.')
  return {...row,updatedAt:new Date().toISOString()}
 })
 const combined=[...ctx.rows.filter(r=>!ids.has(r.id.toLowerCase())),...values]
 for(const row of values){assertWorkspaceInput(row);assertStructuredNote(row,combined)}
 assertImportReferences(values,combined)
 await db.batch(values.map(row=>encode(row,db.revisionOf(row.id))))
 if(!unlocked)throw Error('Administrator session closed.')
 broadcast('changed');refreshDue=true
 try{
  const fresh=await db.list(()=>true)
  if(!unlocked)throw Error('Administrator session closed.')
  if(fresh){ctx.rows=fresh.sort((a,b)=>b.updatedAt.localeCompare(a.updatedAt));refreshDue=false;refresh();return values}
 }catch(error){if(!unlocked||error instanceof db.WorkspaceAccessError)throw error}
 // Do not retry a committed write merely because a subsequent read failed.
 ctx.rows=[...values,...ctx.rows.filter(r=>!ids.has(r.id.toLowerCase()))];refresh();syncState('Saved · refresh before editing',true);return values
}
async function saveMany(rows){
 if(!unlocked)throw Error('Administrator session closed.')
 const notes=completionNotes(rows)
 if(notes.length)return commitMixed([...rows,...notes])
 rows.forEach(assertWorkspaceInput)
 await db.updateMany(rows)
 if(!unlocked)throw Error('Administrator session closed.')
 broadcast('changed')
 refreshDue=true
 await recheck(true)
}
import {assistant} from './assistant.js'
import * as db from './store.js'
import {button,action,esc,toast,editor,reset,palette} from './ui.js'
import * as plan from './planner.js'
import * as study from './study.js'
import * as research from './research.js'
import {isResearchNote} from './research-model.js'
import * as execution from './execution.js'
import {isExecutionNote,completionNoteForTask} from './execution-model.js'
import * as academicCareer from './academic-career.js'
import {isAcademicCareerNote} from './academic-career-model.js'
import * as integrations from './integrations.js'
import {isIntegrationNote} from './integration-model.js'
import {assertStructuredNote} from './structured-notes.js'
import {assertImportReferences,uuid} from './validation.js'
import {encode} from './records.js'
import * as library from './knowledge.js'
import * as finance from './finance.js'
import {overview,preferences,openDeadline} from './home.js'
import {dailyAlert} from './routines.js'
import {focusPanel} from './focus.js'
import {assertWorkspaceInput} from './input-validation.js'

const icons={
 Focus:'M12 3v3 M12 18v3 M3 12h3 M18 12h3 M12 6a6 6 0 1 0 0 12a6 6 0 1 0 0-12',
 Overview:'M3 3h7v7H3z M14 3h7v7h-7z M3 14h7v7H3z M14 14h7v7h-7z',
 Tasks:'M3 6l2 2 4-5 M3 16l2 2 4-5 M12 6h9 M12 16h9',
 Calendar:'M3 5h18v16H3z M3 10h18 M8 3v4 M16 3v4',
 Projects:'M2 6h8l2 3h10v11H2z M2 10h20',
 Academics:'M2 9l10-5 10 5-10 5z M6 11v6q6 5 12 0v-6 M22 9v8',
 Research:'M8 3h8 M10 3v7L3 21h18l-7-11V3 M7 15h10',
 Integrations:'M10 7H6a4 4 0 0 0 0 8h4 M14 7h4a4 4 0 0 1 0 8h-4 M8 11h8',
 Career:'M3 7h18v13H3z M8 7V4h8v3 M3 12q9 4 18 0 M12 13v3',
 Finance:'M20 8H4q-3-1 0-4h15 M3 6v14h18V8 M21 12h-6v4h6',
 Notes:'M4 3h16v12l-6 6H4z M14 21v-6h6 M8 8h8 M8 12h4',
 Documents:'M5 2h9l5 5v15H5z M14 2v6h5 M9 12h6 M9 16h6',
 Analytics:'M4 20V10 M11 20V4 M18 20v-7 M2 20h20',
 Notifications:'M4 18h16l-2-4V9a6 6 0 0 0-12 0v5z M10 21h4',
 Settings:'M3 6h6m4 0h8 M3 18h10m4 0h4 M9 4h4v4H9z M13 16h4v4h-4z'
}
function icon(d){
 return `<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linejoin="round" stroke-linecap="round"><path d="${d}"/></svg>`
}
const pages=['Overview','Focus',...Object.keys(icons).filter(p=>!['Overview','Focus'].includes(p))]
const defaults={name:'',timezone:'Asia/Dhaka',currency:'BDT',theme:'Dark'}
const ctx={page:'Overview',rows:[],edit,save,saveMany,commitMixed,remove,go,toast,esc,button,action,refresh,latestRows,loadVersion:db.fileVersion,loadVersionIndex:db.fileVersionIndex,form:(...args)=>editor(ctx,...args)}
async function latestRows(){
 if(!unlocked)throw Error('Administrator session closed.')
 const fresh=await db.list(()=>true)
 if(!unlocked||!fresh)throw Error('Workspace changed while loading. Retry.')
 ctx.rows=fresh.sort((a,b)=>b.updatedAt.localeCompare(a.updatedAt))
 refreshDue=true
 return ctx.rows
}
function edit(type,row={}){
 if(type==='Note'&&isResearchNote(row))return research.editResearchNote(ctx,row)
 if(type==='Note'&&isExecutionNote(row))return execution.editExecutionNote(ctx,row)
 if(type==='Note'&&isAcademicCareerNote(row))return academicCareer.editAcademicCareerNote(ctx,row)
 if(type==='Note'&&isIntegrationNote(row))return integrations.openIntegrationRecord(ctx,row)
 if(['Task','Event','Project'].includes(type))return plan.editPlan(ctx,type,row)
 if(type==='Document'&&row.id){
   return db.fileVersionIndex(row.id).then(versions=>library.editKnowledge(ctx,type,{...row,versions})).catch(e=>toast(e.message))
 }
 if(['Document','Note'].includes(type))return library.editKnowledge(ctx,type,row)
 if(study.studyPages[type])return study.editStudy(ctx,type,row)
 go('Finance')
}
async function save(row){
 if(!unlocked)throw Error('Administrator session closed.')
 const value={...row,id:row.id||crypto.randomUUID(),updatedAt:new Date().toISOString()}
 if(row.id&&!ctx.rows.includes(row)&&!db.revisionOf(row.id))throw Error('This record is no longer available. Refresh to continue.')
 assertWorkspaceInput(value)
 assertStructuredNote(value,ctx.rows)
 const transitions=completionNotes([value])
 if(transitions.length){await commitMixed([value,...transitions]);return value}
 await db.put(value)
 if(!unlocked)throw Error('Administrator session closed.')
 broadcast('changed')
 if(value.type==='Document'){
   value.filename=value.attachment?.name||value.filename
   delete value.attachment
   delete value.versions
 }
 ctx.rows=[value,...ctx.rows.filter(r=>r.id!==value.id)]
 refresh()
 return value
}
async function remove(row){
 if(!unlocked)throw Error('Administrator session closed.')
 const linked=ctx.rows.find(r=>[r.projectId,r.parentId,r.dependencyId,r.datasetId,r.applicationId,r.subscription,r.courseId,r.linkId,r.paperId,r.account,r.destination,...(r.linkedIds||[])].includes(row.id))
 if(linked){alert('Unlink this from '+linked.title+' first.');return false}
 if(!confirm('Permanently delete “'+row.title+'” and all its versions?'))return false
 await db.drop(row)
 if(!unlocked)throw Error('Administrator session closed.')
 broadcast('changed')
 ctx.rows=ctx.rows.filter(r=>r.id!==row.id)
 refresh()
 return true
}
function go(page){
 if(!pages.includes(page))return
 ctx.page=page
 if(location.hash!=='#'+page)history.pushState(null,'','#'+page)
 refresh()
 window.scrollTo(0,0)
}
const create=['Task','Event','Project','Note','Document','Course','Paper','Application'].map(t=>['New '+t.toLowerCase(),()=>edit(t)])
function search(){
 palette([['Ask LifeOS',()=>assistant(ctx)],...create,...pages.map(p=>['Go to '+p,()=>go(p)]),...ctx.rows.filter(r=>r.type!=='Preferences').map(r=>[r.type+' · '+r.title,()=>edit(r.type,r),[r.notes,r.tags,r.doi,r.authors,r.category,r.date].join(' ')])])
}
function content(page){
 if(page==='Focus')return execution.executionPanel(ctx)+focusPanel(ctx)
 if(page==='Calendar')return plan.render(ctx)+(integrations.calendarIntegrationPanel?integrations.calendarIntegrationPanel(ctx):'')
 if(['Tasks','Projects'].includes(page))return plan.render(ctx)
 if(page==='Research')return research.render(ctx)
 if(['Academics','Career'].includes(page))return academicCareer.renderAcademicCareer(ctx)
 if(page==='Integrations')return integrations.integrationsPage(ctx)
 if(['Notes','Documents'].includes(page))return library.render(ctx)
 if(page==='Finance')return finance.render(ctx)
 if(page==='Notifications')return execution.reminderInbox(ctx)+overview(ctx)
 if(page==='Settings')return preferences(ctx)
 return overview(ctx)
}
function refresh(){
 reset()
 const settings=ctx.settings={...defaults,...ctx.rows.find(r=>r.type==='Preferences')}
 ctx.today=new Date().toLocaleDateString('sv-SE',{timeZone:settings.timezone})
 document.documentElement.classList.toggle('light',settings.theme==='Light'||(settings.theme==='System'&&matchMedia('(prefers-color-scheme: light)').matches))
 const {page}=ctx
 document.title=page+' · LifeOS'
 const toggle=()=>{
   const rail=document.querySelector('#rail')
   const open=rail.classList.toggle('open')
   document.querySelector('[aria-label="Menu"]')?.setAttribute('aria-expanded',String(open))
   if(open)rail.querySelector('button.active')?.focus()
   else document.querySelector('[aria-label="Menu"]')?.focus()
 }
 const nav=pages.map(p=>(['Academics','Notes','Analytics'].includes(p)?`<div class="overline">${p==='Academics'?'Areas':p==='Notes'?'Library':'Workspace'}</div>`:'')+action(icon(icons[p])+p,()=>go(p),'nav '+(page===p?'active':''))).join('')
 const title=page==='Overview'?'Today'+(settings.name?', '+esc(settings.name):''):page
 document.querySelector('#app').innerHTML=`<aside id="rail"><div class="brand row">${icon('M12 2a10 10 0 1 0 0 20 10 10 0 1 0 0-20 M3 16Q15 18 16 3 M8 21Q9 9 21 8')}LifeOS</div>
 <nav aria-label="Workspace">${member?.is_admin?button('Users',manage,'nav accent'):''}${nav}</nav><div class="grow"></div><button type="button" class="nav" title="Refresh workspace" id="sync-state">Up to date</button>${button('Ask LifeOS',()=>assistant(ctx),'nav')}</aside>
 <div class="scrim"></div><main><header id="bar" class="row">
 ${action(icon('M3 5h18 M3 12h18 M3 19h18'),toggle,'mobile plain','Menu')}
 ${action(icon('M10 3a7 7 0 1 0 .1 0 M15 15l6 6')+'<span class="desktop">Search workspace</span><kbd class="desktop">Ctrl K</kbd>',search,'plain muted','Search workspace')}
 <span class="grow"></span>${button(db.cloud?'Sign out':'Sign in',db.account,'plain')}${action(icon(icons.Notifications),()=>go('Notifications'),'plain','Reminders')}
 ${button('＋ New',()=>palette(create),'primary')}</header>
 <div class="stack" id="canvas"><div class="spread"><h1>${title}</h1><span class="muted">${new Date().toLocaleDateString('en-GB',{weekday:'long',day:'numeric',month:'long',timeZone:settings.timezone})}</span></div>${content(page)}</div></main>`
 document.querySelector('.scrim').onclick=toggle
 document.getElementById('sync-state').onclick=()=>recheck(true)
 document.querySelector('nav .active')?.setAttribute('aria-current','page')
}
document.addEventListener('keydown',e=>{
 if(!unlocked||document.querySelector('dialog[open]'))return
 if(e.key==='Escape'&&document.querySelector('#rail.open'))document.querySelector('.scrim').click()
 if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='k'){e.preventDefault();search()}
 if(!e.ctrlKey&&!e.metaKey&&!e.altKey&&e.key==='n'&&!e.target.closest('input,textarea,select')){e.preventDefault();edit('Task')}
})
async function boot(){
 if(await db.handleAuthRedirect())return
 if(!db.cloud){
  if(location.hash==='#admin')return db.account()
  return visitorView(()=>{history.replaceState(null,'','#admin');db.account()})
 }
 if(pages.includes(location.hash.slice(1)))ctx.page=location.hash.slice(1)
 try{member=await db.membership()}catch(error){
  if(!(error instanceof db.WorkspaceAccessError))throw error
  member=null
 }
 if(!isAdminMember(member)){
   db.clearSession()
   history.replaceState(null,'','#public')
   return visitorView(()=>{history.replaceState(null,'','#admin');location.reload()},true)
 }
 let imported=0,importFailed=false
 if(member.is_admin){
   try{imported=await db.importOwnerRecords()}
   catch{importFailed=true}
 }
 ctx.rows=(await db.list()).sort((a,b)=>b.updatedAt.localeCompare(a.updatedAt))
 refresh()
 unlocked=true
 if(imported)toast('Imported '+imported+' private records.')
 if(importFailed)document.querySelector('main').insertAdjacentHTML('afterbegin','<p role="alert">Could not import your starter records. Reload to retry.</p>')
 if('BroadcastChannel' in window){
   updates=new BroadcastChannel('lifeos.workspace.'+db.accountId())
   updates.onmessage=({data})=>{
     if(data?.kind==='logout'){lockPrivate()}
     if(data?.kind==='changed'){refreshDue=true;recheck()}
   }
 }
 window.addEventListener('lifeos-logout',()=>broadcast('logout'))
 window.addEventListener('lifeos-access-denied',lockPrivate)
 window.addEventListener('hashchange',()=>{
   const page=location.hash.slice(1)
   if(document.querySelector('dialog[open]'))return history.replaceState(null,'','#'+ctx.page)
   ctx.page=pages.includes(page)?page:'Overview'
   refresh()
 })
 setInterval(()=>recheck(),60000)
 if(ctx.settings.options?.alerts)recheck()
 document.addEventListener('visibilitychange',()=>recheck())
 document.addEventListener('close',()=>{if(refreshDue)recheck()},true)
 window.addEventListener('online',()=>recheck(true))
 window.addEventListener('offline',()=>syncState('Offline · Retry',true))
 window.addEventListener('pageshow',e=>{if(e.persisted)location.reload()})
 matchMedia('(prefers-color-scheme: light)').addEventListener('change',()=>{if(ctx.settings.theme==='System')refresh()})
}
try{await boot()}catch(error){
 if(error instanceof db.WorkspaceAccessError){
   db.clearSession();history.replaceState(null,'','#public')
   visitorView(()=>{history.replaceState(null,'','#admin');location.reload()},true)
 }else document.querySelector('#app').innerHTML='<section class="entry panel stack"><p>Unable to open workspace. '+esc(error.message)+'</p>'+button('Retry',()=>location.reload())+(db.cloud?button('Sign out',db.account):'')+'</section>'
}
