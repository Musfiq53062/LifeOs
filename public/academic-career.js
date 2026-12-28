// Private Academic & Career OS dashboard. Existing typed editors remain the
// canonical course/application/profile workflow; structured notes add provenance.
import {render as studyRender} from './study.js'
import {printText} from './portfolio.js'
import {cvDocx} from './docx-export.js'
import {academicCareerSchemas,academicCareerSummary,makeAcademicCareerNote,parseAcademicCareerNote,isAcademicCareerNote,traceableCV,cvLatex} from './academic-career-model.js'
import {safeURL} from './validation.js'

const academicKinds=['Degree audit','Transcript','Academic milestone','Study plan']
const careerKinds=['Internship circular','JD criterion','CV draft','CV claim','Interview & follow-up']
const panel=(title,body)=>`<section class="panel stack"><h2>${title}</h2>${body}</section>`
const noData=message=>`<p class="empty">${message}</p>`
const labelFor=m=>m.fields.verification||m.fields.status||'Private plan'
function fieldHTML(key,d,value,esc){
 const attrs=`name="${esc(key)}" ${d.required?'required':''} ${d.maxLength?`maxlength="${d.maxLength}"`:''} ${d.min!=null?`min="${d.min}"`:''} ${d.max!=null?`max="${d.max}"`:''}`
 const label=esc(d.label)
 if(d.type==='select')return `<label>${label}<select ${attrs}><option value="">Choose…</option>${d.options.map(x=>`<option value="${esc(x)}" ${x===value?'selected':''}>${esc(x)}</option>`).join('')}</select></label>`
 if(d.type==='textarea')return `<label style="grid-column:1/-1">${label}<textarea ${attrs} rows="4">${esc(value??'')}</textarea></label>`
 return `<label>${label}<input ${attrs} type="${esc(d.type)}" ${d.type==='number'?`step="${d.step}"`:''} value="${esc(value??'')}"></label>`
}
function localDownload(name,type,content){
 const url=URL.createObjectURL(new Blob([content],{type}))
 const a=document.createElement('a');a.href=url;a.download=name;document.body.append(a);a.click();a.remove()
 setTimeout(()=>URL.revokeObjectURL(url),500)
}
function exportCV(ctx,m){
 let result
 try{result=traceableCV(m.id,ctx.rows)}catch(e){ctx.toast(e.message);return}
 const {esc}=ctx,modal=document.createElement('dialog')
 modal.style.width='min(680px,94vw)'
 modal.innerHTML=`<div class="stack" style="padding:16px"><div class="spread"><h2>Reviewed CV export</h2><button type="button" data-close>Close</button></div>
 <p class="muted">Only confirmed linked claims are included. Review contact details and every statement before sharing. This does not submit an application.</p>
 <pre style="white-space:pre-wrap;max-height:20rem;overflow:auto" aria-label="CV preview">${esc(result.text)}</pre>
 <details><summary>Claim traceability · ${result.claims.length}</summary>${result.claims.map(c=>`<div class="item"><span>${esc(c.statement)}<br><small>${esc(c.verification)} · ${esc(c.proof)}</small></span></div>`).join('')}</details>
 <div class="row" style="flex-wrap:wrap"><button type="button" data-print>Print / Save PDF</button><button type="button" data-docx>Download DOCX</button><button type="button" data-txt>Download TXT</button><button type="button" data-tex>Download LaTeX</button></div></div>`
 document.body.append(modal)
 modal.querySelector('[data-close]').onclick=()=>modal.close()
 modal.querySelector('[data-print]').onclick=()=>printText(result.text)
 modal.querySelector('[data-docx]').onclick=()=>localDownload('reviewed-cv.docx','application/vnd.openxmlformats-officedocument.wordprocessingml.document',cvDocx(result.text))
 modal.querySelector('[data-txt]').onclick=()=>localDownload('reviewed-cv.txt','text/plain;charset=utf-8',result.text)
 modal.querySelector('[data-tex]').onclick=()=>localDownload('reviewed-cv.tex','text/plain;charset=utf-8',cvLatex(result.text))
 modal.onclose=()=>modal.remove()
 modal.showModal()
}
export function editAcademicCareerNote(ctx,row){
 const m=parseAcademicCareerNote(row)
 if(!m){ctx.toast('This reserved record is malformed and has not been counted.');return}
 return editMetadata(ctx,m.kind,row)
}
function editMetadata(ctx,kind,row=null,initial=null){
 const schema=academicCareerSchemas[kind],{esc}=ctx
 const existing=row?parseAcademicCareerNote(row):null
 if(row&&!existing){ctx.toast('Invalid structured record.');return}
 const values={...existing?.fields}
 if(!row){
  if(schema.fields.verification)values.verification='Unverified'
  if(kind==='Internship circular'&&initial){values.titleSnapshot=initial.title;values.organizationSnapshot=initial.organization;values.deadline=initial.date;values.sourceUrl=initial.url;values.checkedOn=ctx.today}
  if(kind==='JD criterion'&&initial){values.circularCheckedOn=academicCareerSummary(ctx.rows,ctx.today).applications.find(a=>a.record.id===initial.id)?.circular?.fields.checkedOn}
  if(kind==='CV draft'){values.status='Draft';values.version=ctx.today;values.displayName=ctx.settings?.name||''}
  if(kind==='Study plan')values.studyDate=ctx.today
  if(kind==='Interview & follow-up'&&initial){values.scheduledOn=initial.interview||initial.followup||ctx.today;values.status='Planned'}
 }
 const selected=new Set(existing?.linkedIds||(initial?[initial.id]:[]))
 const candidates=ctx.rows.filter(r=>schema.linkTypes.includes(r.type)).sort((a,b)=>a.title.localeCompare(b.title))
 const modal=document.createElement('dialog')
 modal.style.width='min(760px,94vw)'
 modal.setAttribute('aria-label',kind+' editor')
 modal.innerHTML=`<form class="stack" style="padding:16px"><div class="spread"><h2>${row?'Edit':'New'} ${esc(kind)}</h2><button type="button" data-close>Cancel</button></div>
 <p class="muted">Use actual records only. Owner confirmation is distinct from source confirmation. Unverified information is not counted as confirmed, and a saved opportunity does not imply an application was sent.</p>
 <label>Title<input name="title" required maxlength="250" value="${esc(existing?.title||(initial?(kind+' · '+initial.title).slice(0,250):''))}"></label>
 <div class="grid">${Object.entries(schema.fields).map(([k,d])=>fieldHTML(k,d,values[k],esc)).join('')}</div>
 <fieldset style="max-height:16rem;overflow:auto"><legend>Linked records · ${schema.minLinks} minimum / ${schema.maxLinks} maximum</legend>
 ${candidates.map(r=>`<label class="row"><input type="checkbox" name="linked" value="${esc(r.id)}" ${selected.has(r.id)?'checked':''}>${esc(r.type)} · ${esc(r.title)}</label>`).join('')||'<p class="muted">Create related records first.</p>'}</fieldset>
 <label>Project (optional)<select name="projectId"><option value="">No project</option>${ctx.rows.filter(r=>r.type==='Project').map(r=>`<option value="${esc(r.id)}" ${r.id===existing?.projectId?'selected':''}>${esc(r.title)}</option>`).join('')}</select></label>
 ${kind==='CV claim'?'<p class="muted">Link one CV version and one supporting record. Enter the exact reviewed statement and matching evidence title. Research publications must have evidence in Research Mission Control.</p>':''}
 <p role="alert"></p><div class="spread">${row?'<button type="button" class="danger" data-delete>Delete</button>':'<span></span>'}<button type="submit" class="primary">Save</button></div></form>`
 document.body.append(modal);modal.showModal()
 const form=modal.querySelector('form'),alert=form.querySelector('[role=alert]')
 let busy=false,dirty=false
 form.addEventListener('input',()=>{dirty=true})
 if(kind==='CV draft')form.addEventListener('change',e=>{if(e.target.name==='linked'&&e.target.checked){const selected=ctx.rows.find(r=>r.id===e.target.value&&r.type==='ProfileItem'&&r.kind==='CV version');if(selected?.version)form.elements.namedItem('version').value=selected.version}})
 const verify=form.elements.namedItem('verification')
 if(verify)verify.addEventListener('change',()=>{const d=form.elements.namedItem('confirmedOn');if(d){if(verify.value==='Unverified')d.value='';else if(!d.value)d.value=ctx.today}})
 function close(){if(!busy&&(!dirty||confirm('Discard unsaved changes?')))modal.close()}
 form.querySelector('[data-close]').onclick=close
 modal.oncancel=e=>{e.preventDefault();close()};modal.onclose=()=>modal.remove()
 form.onsubmit=async e=>{
  e.preventDefault();if(busy)return;busy=true;form.inert=true;alert.textContent='Saving…'
  try{
   const f=new FormData(form),fields={}
   for(const [k,d] of Object.entries(schema.fields)){const v=String(f.get(k)??'').trim();if(v)fields[k]=d.type==='number'?Number(v):v}
   const rows=ctx.latestRows?await ctx.latestRows():ctx.rows
   if(row&&rows.find(r=>r.id===row.id)?.updatedAt!==row.updatedAt)throw Error('This record changed. Reopen it before saving.')
   if(row&&!rows.some(r=>r.id===row.id))throw Error('This record no longer exists.')
   const candidate=makeAcademicCareerNote({kind,title:String(f.get('title')).trim(),fields,linkedIds:f.getAll('linked'),projectId:f.get('projectId')||undefined},row?.id,rows)
   await ctx.save({...candidate,date:ctx.today});modal.close();ctx.toast('Academic/career record saved')
  }catch(err){alert.textContent=err.message}
  finally{busy=false;form.inert=false}
 }
 const del=form.querySelector('[data-delete]')
 if(del)del.onclick=async()=>{if(busy||!confirm('Delete this private structured record?'))return;busy=true;try{if(await ctx.remove(row))modal.close()}catch(e){alert.textContent=e.message}finally{busy=false}}
 return modal
}
function detailCard(ctx,m){
 const {esc,button}=ctx,row=ctx.rows.find(r=>r.id===m.id)
 const f=m.fields
 const details=[f.status,f.category,f.studyDate,f.dueDate,f.scheduledOn,f.checkedOn,f.asOf,f.completedOn,f.confirmedOn,f.version].filter(Boolean).join(' · ')
 const desc=f.topic||f.criterion||f.claim||f.outstanding||f.deliverable||f.nextAction||f.description||f.preparation||''
 const source=f.sourceUrl&&safeURL(f.sourceUrl)?`<a href="${esc(f.sourceUrl)}" target="_blank" rel="noopener noreferrer">Source</a>`:''
 const linked=m.linkedIds.map(id=>ctx.rows.find(x=>x.id===id)?.title).filter(Boolean).join(' · ')
 return `<div class="item" style="flex-wrap:wrap"><div class="grow" style="min-width:180px"><strong>${esc(m.title)}</strong> <span class="pill">${esc(labelFor(m))}</span><small class="muted" style="display:block">${esc(details)}${details&&linked?' · ':''}${esc(linked)}</small>${desc?`<p style="white-space:pre-wrap">${esc(desc.slice(0,500))}</p>`:''}</div><div class="row">${source}${button('Edit',()=>editAcademicCareerNote(ctx,row))}${m.kind==='CV draft'?button('Export reviewed CV',()=>exportCV(ctx,m)):''}</div></div>`
}
export function renderAcademicCareer(ctx){
 const {esc,button}=ctx,summary=academicCareerSummary(ctx.rows,ctx.today),academic=ctx.page==='Academics',kinds=academic?academicKinds:careerKinds
 const models=summary.models.filter(m=>kinds.includes(m.kind))
 const cards=kinds.map(kind=>panel(esc(kind),`<div class="spread"><p class="muted">${models.filter(m=>m.kind===kind).length} records</p>${button('+ Add '+kind.toLowerCase(),()=>editMetadata(ctx,kind))}</div>${models.filter(m=>m.kind===kind).map(m=>detailCard(ctx,m)).join('')||noData('No records yet.')}`)).join('')
 let overview
 if(academic){
  const transcript=summary.transcripts.map(m=>`<div class="item"><div class="grow"><b>${esc(m.fields.institution)} · ${esc(m.fields.program)}</b><small class="muted" style="display:block">${esc(m.fields.asOf)} · ${esc(m.fields.verification)}</small></div><strong>${esc(m.fields.cgpa)} / ${esc(m.fields.scale)}</strong></div>`).join('')
  const audits=summary.audits.map(m=>`<div class="item"><div class="grow"><b>${esc(m.fields.program)} · ${esc(m.fields.status)}</b><small class="muted" style="display:block">${esc(m.fields.verification)} · ${esc(m.fields.asOf)}</small></div><span>${m.fields.earnedCredits!=null?esc(m.fields.earnedCredits)+' / ':''}${esc(m.fields.requiredCredits)} required credits</span></div>`).join('')
  overview=panel('Degree & transcript dashboard',`<p class="muted">A course-ledger estimate is not an official transcript CGPA. Confirm transcript values separately.</p><div class="grid"><div><small>Local course estimate</small><h2>${summary.ledger.cgpa==null?'—':summary.ledger.cgpa.toFixed(2)+' / '+summary.ledger.scale}</h2><small class="muted">${summary.ledger.gradedCredits} graded credits recorded</small></div><div><small>Upcoming study plans</small><h2>${summary.upcoming.length}</h2><small class="muted">${summary.milestones.filter(m=>m.fields.status!=='Completed').length} incomplete milestones</small></div></div><h3>Confirmed transcript</h3>${transcript||noData('No confirmed transcript value.')}${summary.transcriptConflicts.length?'<p class="danger">Conflicting transcript snapshots excluded.</p>':''}<h3>Confirmed degree requirements</h3>${audits||noData('No confirmed degree audit.')}${summary.auditConflicts.length?'<p class="danger">Conflicting degree audits excluded.</p>':''}`)
 }else{
  const applications=summary.applications.map(({record:r,circular,fit,activities})=>`<div class="item" style="flex-wrap:wrap"><div class="grow"><b>${esc(r.title)} · ${esc(r.organization||'')}</b><small class="muted" style="display:block">${esc(r.status||'Saved')} · ${circular?esc(circular.fields.verification)+' circular · checked '+esc(circular.fields.checkedOn):'No confirmed circular'}${r.date?' · deadline '+esc(r.date):''}${r.date&&r.date<ctx.today?' (past date)':''}</small><p>Required fit: ${fit.required.supported}/${fit.required.total} supported · ${fit.required.missing} gaps · ${fit.required.unknown} unknown<br>Nice-to-have: ${fit.preferred.supported}/${fit.preferred.total} supported · ${activities.length} tracked activities</p></div><div class="row" style="flex-wrap:wrap">${button('Verify circular',()=>editMetadata(ctx,'Internship circular',null,r))}${button('Add JD criterion',()=>editMetadata(ctx,'JD criterion',null,r))}${button('Track interview / follow-up',()=>editMetadata(ctx,'Interview & follow-up',null,r))}</div></div>`).join('')
  overview=panel('Internship opportunity & fit tracker',`<p class="muted">Fit is an evidence inventory, not a hiring prediction. A confirmed circular is not proof an opportunity is currently open. No application is sent automatically.</p>${applications||noData('Add an application record to track a role.')}`)
 }
 const stale=ctx.rows.filter(r=>isAcademicCareerNote(r)&&summary.stale.includes(r.id)).filter(r=>{const m=parseAcademicCareerNote(r);return !m||kinds.includes(m.kind)})
 const warning=stale.length?panel('Excluded or stale structured records',`<p class="muted">These records have invalid or stale source links and are excluded from confirmed summaries.</p>${stale.map(r=>`<div class="item"><span class="grow">${esc(r.title)}</span>${button('Review',()=>editAcademicCareerNote(ctx,r))}</div>`).join('')}`):''
 return `<div class="stack">${overview}${cards}${warning}<section class="panel"><h2>${academic?'Course & assessment ledger (local estimate)':'Application & profile records (manual workflow)'}</h2><small class="muted">${academic?'The CGPA below is calculated only from entered course grades.':'The original draft builder remains an editable draft, not a verified CV export.'}</small></section>${studyRender(ctx)}</div>`
}
