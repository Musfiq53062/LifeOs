import {parseCalendarSnapshot,reviewCalendarSnapshot,calendarDisplay,parseGitHubSnapshot,repositoryURL,cmsDraft,redactedDiagnostics,integrationNote,parseIntegrationNote,isIntegrationNote} from './integration-model.js'
import {safeURL} from './validation.js'

const dayShift=(date,n)=>new Date(Date.parse(date)+86400000*n).toISOString().slice(0,10)
const stamp=()=>new Date().toISOString()
const modal=()=>document.querySelector('#modal')
const byKind=(rows,kind)=>rows.map(row=>({row,note:parseIntegrationNote(row,rows)})).filter(({note})=>note?.kind===kind).sort((a,b)=>b.note.importedAt.localeCompare(a.note.importedAt))
let tab='Calendar'
const types=['Calendar','GitHub','Public links','Diagnostics']
function link(ctx,url,label){
 return safeURL(url)?'<a href="'+ctx.esc(url)+'" target="_blank" rel="noopener noreferrer">'+ctx.esc(label)+'</a>':''
}
function openDialog(ctx,title,body){
 const el=modal()
 el.innerHTML='<div class="stack"><div class="spread"><h2>'+ctx.esc(title)+'</h2>'+ctx.button('Close',()=>el.close(),'plain')+'</div>'+body+'</div>'
 el.showModal()
 return el
}
const fileLimit=262144
async function readSnapshotFile(file){
 if(!file||file.size>fileLimit)throw Error('Choose a snapshot file up to 256 KiB.')
 return file.text()
}
function sourceMatch(ctx,kind,source,data){
 const rows=byKind(ctx.rows,kind).filter(({note})=>kind==='github'?note.data.repository.toLowerCase()===data.repository.toLowerCase():note.source.normalize('NFC').trim().toLowerCase()===source.normalize('NFC').trim().toLowerCase())
 if(rows.length>1)throw Error('Multiple snapshots use this source name. Resolve the duplicate records before replacing any.')
 return rows[0]?.row
}
async function saveSnapshot(ctx,kind,source,data){
 // Recheck the private source before any replacement. This is a manual local
 // save only; no calendar provider, GitHub or CMS mutation is performed.
 if(ctx.latestRows)await ctx.latestRows()
 const existing=sourceMatch(ctx,kind,source,data)
 if(existing&&!confirm('Replace the previous private snapshot of this source? No external records will be changed.'))return false
 await ctx.save(integrationNote(kind,source,data,stamp(),existing||{},existing?.linkedIds||[]))
 ctx.toast('Private snapshot saved.')
 return true
}
function occurrenceList(ctx,occurrences,zone,review,copy){
 const {esc}=ctx
 if(!occurrences.length)return '<div class="empty">No occurrences in the selected date range.</div>'
 const dup=new Set(review?.duplicate||[]),conf=new Map((review?.conflicts||[]).map(c=>[c.occurrence,c.with]))
 return '<div class="stack">'+occurrences.map(occ=>{
  const d=calendarDisplay(occ,zone),sameDay=!occ.allDay&&d.start===d.end&&d.startTime<d.endTime&&occ.start.slice(17,19)==='00'&&occ.end.slice(17,19)==='00'
  const btn=copy&&sameDay&&!dup.has(occ)?ctx.button('Review local copy',()=>copyOccurrence(ctx,occ,zone),'link'):''
  return '<article class="panel stack"><div class="spread"><strong>'+esc(occ.title)+'</strong><span class="small muted">'+esc(d.when)+'</span></div>'+
  (dup.has(occ)?'<p class="muted small">Duplicate of a saved occurrence or matching LifeOS event; no additional copy is offered.</p>':'')+
  (conf.has(occ)?'<p class="warn small">Time overlap with '+esc(conf.get(occ).join(', '))+'</p>':'')+
  '<details><summary>Source identity</summary><p class="small">'+esc(occ.uid)+'</p></details>'+btn+'</article>'
 }).join('')+'</div>'
}
async function copyOccurrence(ctx,occ,zone){
 if(ctx.latestRows)await ctx.latestRows()
 const currentZone=ctx.settings?.timezone||zone,d=calendarDisplay(occ,currentZone)
 if(occ.allDay||d.start!==d.end||!(d.startTime<d.endTime)||occ.start.slice(17,19)!=='00'||occ.end.slice(17,19)!=='00')throw Error('Only single-day timed events at minute precision can be copied into LifeOS.')
 const original='Manual local copy from calendar source occurrence: '+occ.uid+'; '+occ.start+' – '+occ.end+'. No external synchronization.'
 const existing=ctx.rows.find(row=>row.type==='Event'&&(row.notes===original||row.title?.trim().toLowerCase()===occ.title.trim().toLowerCase()&&row.time===d.startTime&&row.end===d.endTime&&row.date<=d.start&&(!row.until||row.until>=d.start)&&(row.date===d.start||row.repeat==='Daily'||row.repeat==='Weekly'&&(Date.parse(d.start)-Date.parse(row.date))%604800000===0||row.repeat==='Monthly'&&row.date.slice(8)===d.start.slice(8))))
 if(existing)throw Error('A matching LifeOS event already exists.')
 const draft={type:'Event',title:occ.title,date:d.start,time:d.startTime,end:d.endTime,repeat:'Never',category:'Calendar snapshot',notes:original}
 if(!confirm('Review this local copy in the Event editor? The external calendar will not be changed.'))return
 if(modal().open)modal().close()
 ctx.edit('Event',draft)
}

function importCalendar(ctx){
 const today=ctx.today,zone=ctx.settings?.timezone||'UTC'
 const el=openDialog(ctx,'Import a read-only calendar snapshot',`<form data-calendar-import class="stack">
 <p class="muted">Choose a reviewed .ics file. Only event title, source ID, date and time are retained. Descriptions, attendees, links, attachments and alarms are not imported. Imports never update external calendars. Only daily, weekly and monthly recurrence, simple weekly days, and explicit EXDATE are supported; unsupported groups are reported and omitted.</p>
 <label>Source name<input name="source" required maxlength="120" placeholder="e.g., University calendar"></label>
 <div class="grid"><label>Preview from<input name="start" type="date" required value="${ctx.esc(today)}"></label><label>Preview through<input name="end" type="date" required value="${ctx.esc(dayShift(today,30))}"></label></div>
 <p class="small">Times without timezone are interpreted in <strong>${ctx.esc(zone)}</strong>. Saved timestamps are an import-time snapshot, not a live subscription.</p>
 <label>Calendar file<input type="file" name="file" accept=".ics,text/calendar" required></label>
 <button class="primary" type="submit">Preview calendar</button>
 <p class="error" role="alert"></p><div data-preview></div></form>`)
 const form=el.querySelector('form'),error=form.querySelector('[role=alert]'),preview=form.querySelector('[data-preview]')
 let reviewed=null,serial=0
 const invalidate=()=>{reviewed=null;serial++;preview.replaceChildren();error.textContent=''}
 form.addEventListener('input',invalidate)
 form.onsubmit=async e=>{
  e.preventDefault()
  const request=++serial
  const file=form.elements.file.files[0],source=form.elements.source.value.trim(),start=form.elements.start.value,end=form.elements.end.value
  if(!source){error.textContent='Enter a source name.';return}
  preview.replaceChildren();error.textContent='';reviewed=null
  try{
   const data=parseCalendarSnapshot(await readSnapshotFile(file),{start,end,timezone:zone})
   if(serial!==request||!el.open)return
   reviewed={data,source}
   const review=reviewCalendarSnapshot(data,ctx.rows,source,zone)
   const duplicate=review.duplicate.length,overlaps=review.conflicts.length
   preview.innerHTML='<section class="panel stack"><h3>Private import preview</h3><p>'+ctx.esc(data.occurrences.length)+' occurrences · '+ctx.esc(duplicate)+' duplicates · '+ctx.esc(overlaps)+' time conflicts · '+ctx.esc(data.skipped)+' omitted definitions · '+ctx.esc(data.duplicates)+' duplicate/override definitions</p>'+
    (data.warnings.length?'<ul class="small">'+data.warnings.map(w=>'<li>'+ctx.esc(w)+'</li>').join('')+'</ul>':'')+
    occurrenceList(ctx,data.occurrences.slice(0,20),zone,review,false)+(data.occurrences.length>20?'<p class="small muted">First 20 shown; all validated occurrences are included in the snapshot.</p>':'')+
    '<div class="spread"><span class="small muted">No external calendar changes.</span><button type="button" data-save class="primary">Save this private snapshot</button></div></section>'
   preview.querySelector('[data-save]').onclick=async event=>{
    const button=event.currentTarget
    if(!reviewed||button.disabled)return
    button.disabled=true
    try{
     const target=reviewed
     if(!confirm('Save the reviewed calendar snapshot privately to LifeOS?'))return
     if(await saveSnapshot(ctx,'calendar',target.source,target.data))el.close()
    }catch(errorValue){error.textContent=errorValue.message}
    finally{button.disabled=false}
   }
  }catch(errorValue){if(serial===request&&el.open)error.textContent=errorValue.message}
 }
}
function githubLinks(ctx,repo){
 return '<div class="row">'+link(ctx,repo,'Open repository')+' '+link(ctx,repo+'/actions','GitHub Actions')+' '+link(ctx,repo+'/issues','GitHub issues')+'</div>'
}
function githubTable(ctx,data){
 return '<div class="stack">'+
 '<p class="small muted">Visibility in snapshot: '+ctx.esc(data.visibility)+' · '+ctx.esc(data.runs.length)+' workflow runs · '+ctx.esc(data.issues.length)+' issues · '+ctx.esc(data.pullRequestsOmitted)+' pull requests omitted. These are saved source values, not current live status.</p>'+githubLinks(ctx,data.repository)+
 '<h3>CI workflow runs</h3>'+(data.runs.length?data.runs.map(r=>'<div class="item"><div class="grow"><strong>'+ctx.esc(r.title)+'</strong><p class="small muted">'+ctx.esc(r.status)+(r.conclusion?' · '+ctx.esc(r.conclusion):'')+' · '+ctx.esc(r.updatedAt||'Timestamp unavailable')+' · '+ctx.esc(r.sha?.slice(0,12)||'Revision unavailable')+'</p></div>'+link(ctx,r.url,'Run '+r.id)+'</div>').join(''):'<p class="empty">No runs included in this snapshot.</p>')+
 '<h3>Issues</h3>'+(data.issues.length?data.issues.map(r=>'<div class="item"><div class="grow"><strong>#'+ctx.esc(r.number)+' · '+ctx.esc(r.title)+'</strong><p class="small muted">'+ctx.esc(r.state)+' · '+ctx.esc(r.updatedAt||'Timestamp unavailable')+'</p></div>'+link(ctx,r.url,'Open issue')+'</div>').join(''):'<p class="empty">No issues included in this snapshot.</p>')+'</div>'
}
function importGitHub(ctx){
 const repos=ctx.rows.filter(row=>row.type==='Project'&&repositoryURL(row.repository)).map(row=>repositoryURL(row.repository))
 const el=openDialog(ctx,'Import GitHub CI and issue snapshot',`<form data-github-import class="stack">
 <p class="muted">Read-only import for a selected public repository. No token or external network request is needed. Open the repository or its Actions and Issues pages to see current status; this saved JSON is not a live connection.</p>
 <label>Public GitHub repository URL<input type="url" required name="repo" list="repo-suggestions" placeholder="https://github.com/owner/repository"></label>
 <datalist id="repo-suggestions">${[...new Set(repos)].map(repo=>'<option value="'+ctx.esc(repo)+'"></option>').join('')}</datalist>
 <label>GitHub API response snapshot (.json)<input type="file" name="file" accept=".json,application/json"></label>
 <label>Or paste snapshot JSON<textarea name="json" rows="5" maxlength="262144" placeholder='{ "repository": { ... }, "runs": { "workflow_runs": [ ... ] }, "issues": [ ... ] }'></textarea></label>
 <details><summary>How to build a public snapshot</summary><p class="small">Open public GitHub API pages <code>https://api.github.com/repos/OWNER/REPO</code>, <code>.../actions/runs?per_page=30</code> and <code>.../issues?state=all&amp;per_page=30</code>. Copy each JSON response into the repository, runs and issues fields respectively. Do not include credentials; only validated run and issue fields are kept. Private repositories can only be populated through a separately authorized connector and are never fetched here.</p></details>
 <button class="primary" type="submit">Preview GitHub snapshot</button><p role="alert" class="error"></p><div data-preview></div></form>`)
 const form=el.querySelector('form'),error=form.querySelector('[role=alert]'),preview=form.querySelector('[data-preview]')
 let serial=0,reviewed=null
 form.addEventListener('input',()=>{serial++;reviewed=null;preview.replaceChildren();error.textContent=''})
 form.onsubmit=async e=>{
  e.preventDefault()
  const request=++serial;error.textContent='';reviewed=null;preview.replaceChildren()
  try{
   const repo=form.elements.repo.value.trim(),file=form.elements.file.files[0],pasted=form.elements.json.value.trim()
   if(file&&pasted)throw Error('Choose either a file or pasted JSON, not both.')
   const data=parseGitHubSnapshot(file?await readSnapshotFile(file):pasted,repo)
   if(!el.open||request!==serial)return
   reviewed={data,source:data.repository.slice('https://github.com/'.length).slice(0,120)}
   preview.innerHTML='<section class="panel stack"><h3>Private import preview</h3>'+githubTable(ctx,data)+'<button type="button" data-save class="primary">Save this private snapshot</button></section>'
   preview.querySelector('[data-save]').onclick=async event=>{
    const b=event.currentTarget;if(!reviewed||b.disabled)return;b.disabled=true
    try{
     if(!confirm('Save this read-only GitHub snapshot privately? No GitHub changes will be made.'))return
     if(await saveSnapshot(ctx,'github',reviewed.source,reviewed.data))el.close()
    }catch(exception){error.textContent=exception.message}finally{b.disabled=false}
   }
  }catch(exception){if(request===serial&&el.open)error.textContent=exception.message}
 }
}
function cmsDialog(ctx,row={}){
 const old=parseIntegrationNote(row,ctx.rows),data=old?.kind==='cms'?old.data:{publicTitle:'',publicUrl:'',summary:'',state:'Draft',reviewedAt:null}
 const projects=ctx.rows.filter(r=>r.type==='Project')
 const el=openDialog(ctx,'Public portfolio link review',`<form class="stack" data-cms-form>
 <p class="muted">Prepare a minimal link and summary for manual handoff to a public CMS. Nothing is published or sent to another service. Keep personal, financial, private-account and credential details out of the public copy.</p>
 <label>Public title<input required maxlength="120" name="title" value="${ctx.esc(data.publicTitle)}"></label>
 <label>Public HTTPS link<input required type="url" name="url" value="${ctx.esc(data.publicUrl)}"></label>
 <label>Public summary (optional)<textarea name="summary" maxlength="500" rows="3">${ctx.esc(data.summary)}</textarea></label>
 <label>Related private project (optional)<select name="project"><option value="">None</option>${projects.map(r=>'<option value="'+ctx.esc(r.id)+'" '+(row.linkedIds?.includes(r.id)?'selected':'')+'>'+ctx.esc(r.title)+'</option>').join('')}</select></label>
 <p class="small muted">Current review: ${ctx.esc(data.state)}. Changing an approved link's content requires a new approval. Never publish personal records as part of a demo.</p>
 <p role="alert" class="error"></p>
 <div class="row"><button class="primary" name="action" value="Draft" type="submit">Save private draft</button><button name="action" value="Approved for manual handoff" type="submit">Review and approve manually</button>${old?'<button name="action" value="Withdrawn" type="submit">Withdraw approval</button>':''}</div>
 </form>`)
 const form=el.querySelector('form'),error=form.querySelector('[role=alert]')
 form.onsubmit=async e=>{
  e.preventDefault();error.textContent=''
  const b=e.submitter,state=b?.value||'Draft'
  if(b?.disabled)return
  const newData={publicTitle:form.elements.title.value.trim(),publicUrl:form.elements.url.value.trim(),summary:form.elements.summary.value.trim(),state,reviewedAt:state==='Draft'?null:stamp()}
  if(b)b.disabled=true
  try{
   cmsDraft(newData)
   if(state==='Approved for manual handoff'&&!confirm('Approve ONLY this reviewed public title, link and summary for manual handoff? This does not publish anything.'))return
   const links=form.elements.project.value?[form.elements.project.value]:[]
   if(ctx.latestRows)await ctx.latestRows()
   if(links.some(id=>!ctx.rows.some(r=>r.type==='Project'&&r.id===id)))throw Error('The selected project no longer exists. Retry.')
   const current=row.id?ctx.rows.find(r=>r.id===row.id):null
   if(row.id&&(!current||current.updatedAt!==row.updatedAt))throw Error('The record changed. Reopen it before saving.')
   await ctx.save(integrationNote('cms','Owner link review',newData,stamp(),current||{},links))
   ctx.toast('Private review saved. Nothing was published.')
   el.close()
  }catch(exception){error.textContent=exception.message}finally{if(b)b.disabled=false}
 }
}
function publicCopy(ctx,note){
 const d=note?.data
 if(note?.kind!=='cms'||d.state!=='Approved for manual handoff')throw Error('Link needs explicit approval before manual export.')
 cmsDraft(d)
 const output=JSON.stringify({title:d.publicTitle,url:d.publicUrl,summary:d.summary},null,2)
 const el=openDialog(ctx,'Approved copy · manual handoff','<p class="muted">Only these reviewed public fields are included. No private project ID or notes. Copy this to an authorized CMS yourself; LifeOS will not send it.</p><label>Approved public fields<textarea readonly rows="7">'+ctx.esc(output)+'</textarea></label>')
 el.querySelector('textarea').select()
}
function diagnostics(ctx){
 const syncText=document.querySelector('#sync-state')?.textContent||''
 const sync=syncText.includes('Offline')?'offline':syncText.includes('paused')?'paused':syncText.includes('Up to date')?'up-to-date':'unknown'
 const data=redactedDiagnostics(ctx.rows,{sync,online:navigator.onLine,secure:window.isSecureContext})
 const el=openDialog(ctx,'Review redacted local diagnostics','<p class="muted">Local record counts and connectivity only: no record titles, IDs, URLs, logs, passwords, session tokens, browser history or external telemetry. Counts may reflect a cached workspace in memory; this is not a server health check.</p><pre style="white-space:pre-wrap">'+ctx.esc(JSON.stringify(data,null,2))+'</pre><button class="primary" data-save type="button">Save private diagnostic snapshot</button>')
 el.querySelector('[data-save]').onclick=async event=>{
  const b=event.currentTarget;b.disabled=true
  try{
   if(!confirm('Save this redacted diagnostic summary only to your private workspace?'))return
   await ctx.save(integrationNote('diagnostics','Local diagnostics',data,stamp()))
   ctx.toast('Private diagnostics saved.')
   el.close()
  }catch(exception){ctx.toast(exception.message)}finally{b.disabled=false}
 }
}
function snapshotCard(ctx,row,note){
 const {esc,button}=ctx,data=note.data,meta='<p class="muted small">Source: '+esc(note.source)+' · saved '+esc(note.importedAt)+'</p>'
 let body
 if(note.kind==='calendar'){
  const zone=ctx.settings?.timezone||data.timezone
  let review
  try{review=reviewCalendarSnapshot(data,ctx.rows,note.source,zone)}catch(error){review=null}
  body='<p>'+esc(data.start)+' to '+esc(data.end)+' · '+esc(data.timezone)+' snapshot</p><p class="muted small">'+(review?esc(review.duplicate.length)+' matching duplicates · '+esc(review.conflicts.length)+' time conflicts · ':'Conflict review unavailable; local copies disabled · ')+esc(data.skipped+data.duplicates)+' omitted definitions. Scope: saved snapshot only; no live updates.</p>'+
  (data.warnings.length?'<ul class="small">'+data.warnings.map(w=>'<li>'+esc(w)+'</li>').join('')+'</ul>':'')+
  occurrenceList(ctx,data.occurrences,zone,review,Boolean(review))
 }
 if(note.kind==='github')body=githubTable(ctx,data)
 if(note.kind==='cms')body='<div class="stack"><span class="badge">'+esc(data.state)+'</span><strong>'+esc(data.publicTitle)+'</strong>'+link(ctx,data.publicUrl,'Review public link')+'<p>'+esc(data.summary)+'</p>'+
  (data.reviewedAt?'<p class="small muted">Reviewed '+esc(data.reviewedAt)+'</p>':'')+
  '<div class="row">'+button('Edit review',()=>cmsDialog(ctx,row),'link')+(data.state==='Approved for manual handoff'?button('View approved public copy',()=>publicCopy(ctx,note),'link'):'')+'</div><p class="small muted">Not published by LifeOS.</p></div>'
 if(note.kind==='diagnostics')body='<pre style="white-space:pre-wrap">'+esc(JSON.stringify(data,null,2))+'</pre>'
 return '<section class="panel stack"><div class="spread"><h3>'+esc(row.title)+'</h3>'+button('Delete snapshot',async()=>{if(await ctx.remove(row)&&modal().open)modal().close()},'plain danger')+'</div>'+meta+body+'</section>'
}

export function openIntegrationRecord(ctx,row){
 const note=parseIntegrationNote(row,ctx.rows)
 if(!note)return openDialog(ctx,'Invalid integration record','<p>Reserved integration metadata is malformed. Delete the invalid record or restore a valid snapshot; it is not treated as source evidence.</p>'+ctx.button('Delete invalid record',async()=>{if(await ctx.remove(row))modal().close()},'danger'))
 return openDialog(ctx,row.title,snapshotCard(ctx,row,note))
}
export function calendarIntegrationPanel(ctx){
 const records=byKind(ctx.rows,'calendar'),last=records[0]
 return '<section class="panel stack"><div class="spread"><h2>Read-only calendar snapshots</h2>'+ctx.button('Open integrations',()=>ctx.go('Integrations'),'link')+'</div>'+
 (last?'<p>'+ctx.esc(records.length)+' saved sources · Latest: '+ctx.esc(last.note.source)+' · '+ctx.esc(last.note.data.occurrences.length)+' occurrences in '+ctx.esc(last.note.data.start)+' to '+ctx.esc(last.note.data.end)+'</p>':'<p class="muted">No imported source snapshots yet.</p>')+
 '<p class="small muted">Imports are reviewable snapshots, not external working events or live sync.</p>'+ctx.button('Import .ics snapshot',()=>importCalendar(ctx),'link')+'</section>'
}
export function integrationsPage(ctx){
 const kind=tab==='Calendar'?'calendar':tab==='GitHub'?'github':tab==='Public links'?'cms':'diagnostics'
 const records=byKind(ctx.rows,kind)
 const action=kind==='calendar'?ctx.button('Import .ics snapshot',()=>importCalendar(ctx),'primary'):kind==='github'?ctx.button('Import public GitHub JSON',()=>importGitHub(ctx),'primary'):kind==='cms'?ctx.button('New public link review',()=>cmsDialog(ctx),'primary'):ctx.button('Review redacted diagnostics',()=>diagnostics(ctx),'primary')
 return '<div class="stack"><section class="panel stack"><h2>Integration control center</h2><p>All sources are read-only or manually reviewed. External writes, background provider sync, credential storage and automatic CMS publication are not enabled.</p><div class="row">'+types.map(name=>ctx.button(name,()=>{tab=name;ctx.refresh()},name===tab?'primary':'plain')).join('')+'</div><div>'+action+'</div></section>'+
 (records.length?records.map(({row,note})=>snapshotCard(ctx,row,note)).join(''):'<div class="empty">No '+ctx.esc(tab.toLowerCase())+' records yet. Import or review a genuine source when ready.</div>')+'</div>'
}

export {registerPublicShell,removePublicShell} from './public-shell.js'
