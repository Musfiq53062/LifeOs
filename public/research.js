import {bibtex,readBib,editStudy,filters} from './study.js'
import {researchSchemas,makeResearchNote,parseResearchNote,portfolioSummary,isResearchNote} from './research-model.js'
import {safeURL} from './validation.js'

const views=['Dashboard','Paper Manager','Dataset Registry','Literature Library','Research Planner','Experiment Tracker','Results Manager','Manuscript Manager','Evidence Registry','Research Analytics']
const definitions={
 'Paper Manager':{base:'Paper',hint:'Track paper metadata and working publication status. Register evidence separately before including a paper in confirmed totals.'},
 'Dataset Registry':{base:'Dataset',hint:'Maintain dataset versions, licenses, source links and project associations. Register publication evidence separately.'},
 'Literature Library':{kind:'Literature',hint:'Record review notes, research gaps and relevance alongside linked papers and documents.'},
 'Research Planner':{kind:'Research task',hint:'Plan questions, hypotheses, milestones and next actions against your existing projects and records.'},
 'Experiment Tracker':{base:'Experiment',kind:'Experiment run',hint:'Track reproducible configurations, logs, datasets and actual experiment observations. Link each run to the experiment it describes.'},
 'Results Manager':{kind:'Result',hint:'Catalog measured results, tables and figures against real experiment records and existing uploaded documents. Never enter invented metrics.'},
 'Manuscript Manager':{kind:'Manuscript',hint:'Manage manuscript versions, section progress, linked reference papers and draft documents. Export drafts and citations locally.'},
 'Evidence Registry':{kind:'Evidence',hint:'Register evidence for one existing paper or dataset. Only distinct, valid, confirmed entries count towards the verified research inventory.'}
}
let active='Dashboard'
const display=v=>Array.isArray(v)?v.join(', '):typeof v==='boolean'?(v?'Yes':'No'):String(v??'')
const entriesFor=(rows,kind)=>rows.map(row=>({row,data:parseResearchNote(row,rows)})).filter(item=>item.data?.kind===kind)
export {isResearchNote}
function download(name,text,type='text/plain;charset=utf-8'){
 const a=document.createElement('a');const url=URL.createObjectURL(new Blob([text],{type}));a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000)
}
const bibDownload=papers=>download('references.bib',papers.map(bibtex).join('\n\n'))
const safeFileName=title=>title.normalize('NFKD').replace(/[^a-zA-Z0-9_-]+/g,'-').replace(/^-+|-+$/g,'').slice(0,80)||'manuscript'
function sourceLink(value,esc){return safeURL(value)?`<a href="${esc(value)}" rel="noopener noreferrer" target="_blank">Open source</a>`:''}
const empty=(text,esc)=>`<div class="empty">${esc(text)}</div>`
function section(title,body,esc){return `<section class="panel stack"><h2>${esc(title)}</h2>${body}</section>`}
function related(ctx,ids){return (ids||[]).map(id=>ctx.rows.find(r=>r.id===id)).filter(Boolean)}
function links(ctx,ids){return related(ctx,ids).map(row=>ctx.button(`${row.type} · ${row.title}`,()=>ctx.edit(row.type,row),'pill')).join(' ')}
function projectLink(ctx,id){return id?links(ctx,[id]):''}
function importedBib(ctx){
 const input=prompt('Paste one BibTeX entry. Review its metadata in the paper editor before saving.')
 if(!input)return
 const paper=readBib(input);if(!paper)return ctx.toast('Paste a single supported BibTeX entry with a title.')
 return editStudy(ctx,'Paper',paper)
}

function fieldHTML(key,spec,value,esc){
 const title=esc(spec.label||key),name=esc(key),valueText=esc(display(value))
 const common=`name="${name}" ${spec.required?'required':''} ${spec.maxLength?`maxlength="${esc(spec.maxLength)}"`:''} ${spec.min!==undefined?`min="${esc(spec.min)}"`:''} ${spec.max!==undefined?`max="${esc(spec.max)}"`:''}`
 if(spec.type==='select'||spec.options){
   const options=(spec.options||[]).map(opt=>{const [id,label]=Array.isArray(opt)?opt:[opt,opt];return `<option value="${esc(id)}" ${String(id)===String(value??'')?'selected':''}>${esc(label)}</option>`}).join('')
   return `<label>${title}<select ${common}>${spec.required?'<option value="">Choose…</option>':'<option value="">Not specified</option>'}${options}</select></label>`
 }
 if(spec.type==='boolean'||spec.type==='checkbox')return `<label class="row"><input style="width:auto" type="checkbox" name="${name}" ${value===true?'checked':''}>${title}</label>`
 if(spec.type==='textarea'||spec.type==='multiline')return `<label style="grid-column:1/-1">${title}<textarea ${common} rows="5">${valueText}</textarea></label>`
 return `<label>${title}<input type="${esc(spec.type==='integer'?'number':spec.type==='doi'?'text':spec.type||'text')}" ${common} ${['number','integer'].includes(spec.type)?`step="${spec.type==='integer'||spec.integer?'1':'any'}"`:''} value="${valueText}"></label>`
}
function readField(form,key,spec){
 const element=form.elements.namedItem(key)
 if(spec.type==='boolean'||spec.type==='checkbox')return element.checked
 if(element.disabled)return undefined
 const value=element.value.trim()
 if(value==='')return undefined
 if(spec.type==='number'||spec.type==='integer')return Number(value)
 return value
}

export function editResearchNote(ctx,row){
 const data=parseResearchNote(row)
 if(!data){ctx.toast('This structured research record is malformed or has invalid references. It has not been counted.');return}
 return editMetadata(ctx,data.kind,row)
}

function editMetadata(ctx,kind,row=null,initialRecord=null){
 const {esc}=ctx,schema=researchSchemas[kind]
 if(!schema)throw Error('Unsupported research record.')
 const existing=row?parseResearchNote(row):null
 if(row&&!existing)throw Error('Invalid research record.')
 const fields={...existing?.fields}
 if(!row&&kind==='Result'&&schema.fields.artifactType)fields.artifactType='Metric'
 if(!row&&kind==='Manuscript'&&schema.fields.sectionChecklist)fields.sectionChecklist='[ ] Abstract\n[ ] Introduction\n[ ] Related work\n[ ] Methodology\n[ ] Results\n[ ] Discussion and limitations\n[ ] Conclusion\n[ ] References'
 if(initialRecord&&kind==='Evidence'){
  fields.titleSnapshot=initialRecord.title;fields.confirmedOn=ctx.today
  if(initialRecord.type==='Paper'){
   if(['Accepted','Published'].includes(initialRecord.status))fields.status=initialRecord.status
   fields.venue=initialRecord.venue;fields.doi=initialRecord.doi;fields.sourceUrl=initialRecord.url
  }else{fields.status='Published';fields.version=initialRecord.version;fields.license=initialRecord.license;fields.sourceType='Publication source';fields.sourceUrl=initialRecord.url}
 }
 const matchedIds=new Set(existing?.linkedIds|| (initialRecord?[initialRecord.id]:[]))
 const candidates=ctx.rows.filter(r=>schema.linkTypes.includes(r.type)).sort((a,b)=>a.title.localeCompare(b.title))
 const projects=ctx.rows.filter(r=>r.type==='Project')
 const selectedProject=existing?.projectId||initialRecord?.projectId||''
 const modal=document.createElement('dialog');modal.setAttribute('aria-labelledby','research-editor-title');modal.style.width='min(760px,94vw)'
 modal.innerHTML=`<form class="stack" style="padding:16px;overflow-wrap:anywhere"><div class="spread"><h2 id="research-editor-title">${row?'Edit':'New'} ${esc(kind)}</h2><button type="button" data-close>Cancel</button></div>
 <label>Title<input required name="title" maxlength="250" autofocus value="${esc(existing?.title||(initialRecord?(kind+' · '+initialRecord.title).slice(0,250):''))}"></label>
 <div class="grid">${Object.entries(schema.fields).map(([key,spec])=>fieldHTML(key,spec,fields[key],esc)).join('')}</div>
 <label>Project<select name="projectId"><option value="">No project</option>${projects.map(p=>`<option value="${esc(p.id)}" ${p.id===selectedProject?'selected':''}>${esc(p.title)}</option>`).join('')}</select></label>
 <fieldset style="max-height:16rem;overflow:auto"><legend>Linked records (${schema.minLinks||0} required${schema.maxLinks?' · maximum '+schema.maxLinks:''})</legend>
 ${candidates.length?candidates.map(r=>`<label class="row" style="align-items:start"><input style="width:auto" type="${schema.maxLinks===1?'radio':'checkbox'}" name="linked" value="${esc(r.id)}" ${matchedIds.has(r.id)?'checked':''}>${esc(r.type)} · ${esc(r.title)}</label>`).join(''):'<p class="muted">No eligible records yet. Create the linked paper, dataset, experiment or document first.</p>'}</fieldset>
 ${kind==='Evidence'?'<p class="muted">Use only evidence you actually confirmed. Owner confirmation is distinct from independently reviewed publication evidence. A source link is not automatically verified.</p>':kind==='Result'?'<p class="muted">Select a metric, table or figure. Verified outcomes and artifacts require linked evidence documents or a source URL. Report only measured observations.</p>':kind==='Manuscript'?'<p class="muted">Mark sections complete with [x], leave unfinished sections as [ ]. Add actual LaTeX text for a local draft download. Linked papers are exported as references; review them before submission.</p>':''}
 <p role="alert" class="error"></p><div class="spread">${row?'<button type="button" class="danger" data-remove>Delete</button>':'<span></span>'}<button type="submit" class="primary">Save</button></div></form>`
 document.body.append(modal);modal.showModal()
 const form=modal.querySelector('form'),status=form.querySelector('[role=alert]')
 let busy=false,dirty=false
 form.addEventListener('input',()=>{dirty=true})
 if(kind==='Evidence'){
  const set=(key,value)=>{const el=form.elements.namedItem(key);if(el)el.value=value||''}
  function adjust(target,replace){
   if(!target)return
   const dataset=target.type==='Dataset'
   for(const key of ['authorship','venue','doi','version','license','recordCount','variableCount']){
    const el=form.elements.namedItem(key)
    if(!el)continue
    const allowed=dataset?!['authorship','venue'].includes(key):!['version','license','recordCount','variableCount'].includes(key)
    el.closest('label').hidden=!allowed;el.disabled=!allowed
    if(!allowed)set(key,'')
   }
   if(replace){
    set('titleSnapshot',target.title);set('status',dataset?'Published':['Accepted','Published'].includes(target.status)?target.status:'')
    set('sourceType',dataset?'Publication source':'');set('sourceUrl',target.url);set('venue',dataset?'':target.venue);set('version',dataset?target.version:'');set('license',dataset?target.license:'');set('doi',dataset?'':target.doi);set('authorship','');set('recordCount','');set('variableCount','');set('confirmedOn',ctx.today);set('publicationDate','')
    form.elements.namedItem('title').value=('Evidence · '+target.title).slice(0,250)
   }
  }
  form.addEventListener('change',event=>{if(event.target.name==='linked')adjust(ctx.rows.find(r=>r.id===event.target.value),true)})
  adjust(ctx.rows.find(r=>matchedIds.has(r.id)),false)
 }

 if(kind==='Manuscript'&&form.elements.namedItem('sectionChecklist')){
  const checklist=form.elements.namedItem('sectionChecklist'),panel=document.createElement('div')
  panel.className='stack';panel.style.gridColumn='1/-1';checklist.closest('label').after(panel)
  function drawChecklist(){
   panel.replaceChildren()
   const items=checklist.value.split('\n')
   items.forEach((line,index)=>{
    const match=/^\[([ xX])\]\s*(.*)$/.exec(line);if(!match)return
    const label=document.createElement('label');label.className='row'
    const box=document.createElement('input');box.type='checkbox';box.style.width='auto';box.checked=match[1]!==' '
    box.onchange=()=>{items[index]=`[${box.checked?'x':' '}] ${match[2]}`;checklist.value=items.join('\n');dirty=true}
    label.append(box,document.createTextNode(match[2]||'Unnamed section'));panel.append(label)
   })
  }
  checklist.addEventListener('input',drawChecklist);drawChecklist()
 }
 if(kind==='Result'&&form.elements.namedItem('artifactType')){
  const typeField=form.elements.namedItem('artifactType')
  function adapt(){
   const metric=!typeField.value||typeField.value==='Metric'
   for(const key of ['metric','value','unit']){
    const element=form.elements.namedItem(key);if(!element)continue
    element.closest('label').hidden=!metric;element.disabled=!metric
    element.required=metric&&key!=='unit'
   }
  }
  typeField.addEventListener('change',adapt);adapt()
 }
 function close(){if(!busy&&(!dirty||confirm('Discard unsaved research changes?')))modal.close()}
 modal.onclose=()=>modal.remove();modal.oncancel=e=>{e.preventDefault();close()};form.querySelector('[data-close]').onclick=close
 form.onsubmit=async e=>{
  e.preventDefault();if(busy)return;busy=true;form.inert=true;status.textContent='Saving…'
  try{
   const values=new FormData(form),metadata=Object.fromEntries(Object.entries(schema.fields).map(([key,spec])=>[key,readField(form,key,spec)]).filter(([,value])=>value!==undefined))
   const candidate=makeResearchNote({kind,title:String(values.get('title')).trim(),fields:metadata,linkedIds:values.getAll('linked'),projectId:values.get('projectId')||undefined},row?.id,ctx.rows)
   await ctx.save({...candidate,date:ctx.today});modal.close();ctx.toast('Research record saved')
  }catch(err){status.textContent=err.message}
  finally{busy=false;form.inert=false}
 }
 const remove=form.querySelector('[data-remove]');if(remove)remove.onclick=async()=>{
  if(busy||dirty&&!confirm('Discard unsaved changes and delete this record?'))return
  busy=true;form.inert=true
  try{if(await ctx.remove(row))modal.close()}catch(err){status.textContent=err.message}finally{busy=false;form.inert=false}
 }
}

function baseCard(ctx,row,verified){
 const {esc,button}=ctx
 const meta=[row.authors,row.venue,row.year,row.doi,row.version,row.license,row.date,row.status].filter(Boolean)
 return `<article class="item" data-study-row="${esc(row.id)}" style="align-items:start;overflow-wrap:anywhere"><div class="grow" style="min-width:0"><h3>${esc(row.title)}</h3><p class="muted">${esc(meta.join(' · '))}</p>${row.type==='Experiment'&&row.hypothesis?`<p>${esc(row.hypothesis)}</p>`:''}${row.type==='Experiment'&&row.results?`<details><summary>Recorded results (not independently verified)</summary><p>${esc(row.results)}</p></details>`:''}${row.notes?`<details><summary>${row.type==='Dataset'?'Provenance and notes':'Notes'}</summary><p style="white-space:pre-wrap">${esc(row.notes)}</p></details>`:''}${sourceLink(row.url,esc)} ${projectLink(ctx,row.projectId)} ${row.datasetId?links(ctx,[row.datasetId]):''}</div>
 <div class="row">${['Paper','Dataset'].includes(row.type)?`<span class="pill">${verified?'Confirmed inventory':'Working / unverified'}</span>${button('Register evidence',()=>editMetadata(ctx,'Evidence',null,row))}`:''}${row.type==='Paper'?button('BibTeX',()=>bibDownload([row])):''}${button('Edit',()=>ctx.edit(row.type,row))}</div></article>`
}
function noteCard(ctx,{row,data,valid=true}){
 const {esc,button}=ctx,schema=researchSchemas[data.kind]
 const metadata=Object.entries(data.fields).filter(([,value])=>value!==undefined&&value!==''&&value!==null).map(([key,value])=>{
  const label=schema.fields[key]?.label||key
  return `<div><dt class="muted">${esc(label)}</dt><dd style="white-space:pre-wrap;margin:0;overflow-wrap:anywhere">${esc(display(value))}${typeof value==='string'&&safeURL(value)?' '+sourceLink(value,esc):''}</dd></div>`
 }).join('')
 const publications=related(ctx,data.linkedIds).filter(r=>r.type==='Paper')
 const draftKey=typeof data.fields.latexDraft==='string'&&data.fields.latexDraft.trim()?'latexDraft':null
 const sectionLines=data.kind==='Manuscript'?String(data.fields.sectionChecklist||data.fields.sections||'').split('\n').filter(l=>/^\[[ xX]\]/.test(l)):[]
 const progress=sectionLines.length?`<p class="muted">Manuscript checklist: ${sectionLines.filter(l=>/^\[[xX]\]/.test(l)).length} / ${sectionLines.length} sections marked complete</p>`:''
 return `<article class="item" style="display:block;overflow-wrap:anywhere"><div class="spread"><h3>${esc(data.title)}</h3><span class="pill">${esc(data.kind)}</span></div>${progress}${valid?'':'<p role="status">Stale or invalid links/metadata. Repair before counting.</p>'}<details><summary>Details and sources</summary><dl class="grid">${metadata||'<div class="muted">No metadata entered.</div>'}</dl><p>${links(ctx,data.linkedIds)} ${projectLink(ctx,data.projectId)}</p></details><div class="row">${button('Edit',()=>editResearchNote(ctx,row))}${data.kind==='Manuscript'&&publications.length?button('Download linked BibTeX',()=>bibDownload(publications)):''}${data.kind==='Manuscript'&&draftKey?button('Download LaTeX draft',()=>download(safeFileName(data.title)+'.tex',data.fields[draftKey])):''}</div></article>`
}
function inventory(ctx,summary){
 const {esc}=ctx,venues=new Map()
 for(const {evidence} of summary.papers){
  const name=evidence.fields.venue, key=name.normalize('NFC').trim().toLowerCase()
  const previous=venues.get(key)||{name,count:0};previous.count++;venues.set(key,previous)
 }
 const stats=[['Accepted papers',summary.acceptedCount],['Published datasets',summary.datasetCount],...Array.from(venues.values()).sort((a,b)=>b.count-a.count||a.name.localeCompare(b.name)).map(v=>[v.name,v.count])]
 return `<div class="research-stats">${stats.map(([label,count])=>`<section class="panel"><span class="overline">${esc(label)}</span><div class="metric research-figure">${String(count).padStart(2,'0')}</div></section>`).join('')}</div><p class="muted">${summary.paperCount} confirmed distinct papers · ${summary.publishedPaperCount} published papers · ${summary.datasetCount} confirmed distinct datasets. Working records and conflicting evidence are excluded. Owner-confirmed acceptance is not an independently checked acceptance letter.</p>`
}
function analyticsBody(ctx,summary){
 const {esc,rows}=ctx
 const counts=(kind,field='status')=>{
  const result=new Map();for(const {data} of entriesFor(rows,kind)){const status=data.fields[field]||'Not specified';result.set(status,(result.get(status)||0)+1)}
  return [...result].map(([status,n])=>`<div class="item"><span class="grow">${esc(status)}</span><strong>${n}</strong></div>`).join('')||empty('No recorded entries yet.',esc)
 }
 const history=[...summary.papers,...summary.datasets].map(({record,evidence})=>({record,evidence,date:evidence.fields.publicationDate||evidence.fields.confirmedOn})).sort((a,b)=>b.date.localeCompare(a.date)||a.record.title.localeCompare(b.record.title))
 return `<div class="grid">${section('Research task progress',counts('Research task'),esc)}${section('Experiment run status',counts('Experiment run'),esc)}${section('Result verification status',counts('Result'),esc)}${section('Manuscript progress',counts('Manuscript'),esc)}</div>`+section('Verified research history',history.map(({record,evidence,date})=>`<div class="item"><div class="grow"><strong>${esc(record.title)}</strong><p class="muted">${esc(evidence.fields.status)} · ${esc(evidence.fields.publicationDate?'Publication date':'Evidence confirmation date')}</p></div><time datetime="${esc(date)}">${esc(date)}</time></div>`).join('')||empty('No confirmed research history yet.',esc),esc)
}
function overview(ctx,summary,analytics=false){
 const {esc,button,rows}=ctx
 const verifiedIds=new Set([...summary.papers,...summary.datasets].map(e=>e.record.id))
 const paperRows=rows.filter(r=>r.type==='Paper'),datasetRows=rows.filter(r=>r.type==='Dataset'),experiments=rows.filter(r=>r.type==='Experiment')
 const total=(kind)=>entriesFor(rows,kind).length
 const invalid=rows.filter(r=>isResearchNote(r)&&!parseResearchNote(r,rows)).length
 const workingPapers=paperRows.filter(r=>!verifiedIds.has(r.id)),workingDatasets=datasetRows.filter(r=>!verifiedIds.has(r.id))
 const cards=[['Working / unverified paper records',workingPapers.length],['Working / unverified dataset records',workingDatasets.length],['Experiment records (working inventory)',experiments.length],['Literature entries',total('Literature')],['Research plan entries',total('Research task')],['Experiment runs',total('Experiment run')],['Result artifacts',total('Result')],['Manuscripts',total('Manuscript')]]
 const evidenceList=[...summary.papers,...summary.datasets].map(e=>{
  const f=e.evidence.fields,metadata=[e.record.type,f.status,f.authorship,f.venue,f.doi,f.version,f.license,f.recordCount?`${f.recordCount.toLocaleString('en-US')} records`:null,f.variableCount?`${f.variableCount.toLocaleString('en-US')} variables`:null,f.publicationDate?`Published ${f.publicationDate}`:null,`Confirmed ${f.confirmedOn}`].filter(Boolean)
  return `<div class="item"><div class="grow" style="overflow-wrap:anywhere"><strong>${esc(e.record.title)}</strong><p class="muted">${esc(metadata.join(' · '))}</p><p>${esc(f.sourceType==='Owner confirmation'?'Owner-confirmed (not independently verified)': 'Publication source recorded; review the cited page')} ${sourceLink(f.sourceUrl,esc)}</p></div>${button('Open record',()=>ctx.edit(e.record.type,e.record))}${button('View evidence',()=>editResearchNote(ctx,rows.find(r=>r.id===e.evidence.id)))}</div>`
 }).join('')
 return inventory(ctx,summary)+section('Confirmed evidence-backed inventory',evidenceList||empty('No confirmed publication evidence registered yet.',esc),esc)+section('Working research inventory',`<div class="grid">${cards.map(([label,count])=>`<div><span class="muted">${esc(label)}</span><h3>${count}</h3></div>`).join('')}</div>${invalid?`<p role="status">${invalid} malformed research record(s) excluded. Repair references or restore a valid backup.</p>`:''}<p class="muted">These counts describe records and drafts, not validated scientific findings.</p><details><summary>Working and unverified papers / datasets</summary>${[...workingPapers,...workingDatasets].map(r=>baseCard(ctx,r,false)).join('')||empty('No unverified paper or dataset records.',esc)}</details>`,esc)+(analytics?section('Evidence coverage',`<p>${summary.paperCount} confirmed distinct paper(s) from ${paperRows.length} paper records; ${summary.datasetCount} confirmed distinct dataset(s) from ${datasetRows.length} dataset records.</p><p>Conflicts/exclusions do not contribute to confirmed totals. ${Array.isArray(summary.conflicts)?summary.conflicts.length:0} conflict(s).</p>`,esc)+analyticsBody(ctx,summary):section('Next actions',`<div class="row">${button('+ Add paper',()=>ctx.edit('Paper'))}${paperRows.length?button('Export references',()=>bibDownload(paperRows)):''}${button('Add dataset',()=>ctx.edit('Dataset'))}${button('Plan research',()=>editMetadata(ctx,'Research task'))}${button('Register evidence',()=>editMetadata(ctx,'Evidence'))}</div>`,esc))
}
export function render(ctx){
 const {rows,button,esc}=ctx,summary=portfolioSummary(rows)
 const nav=`<nav class="row" aria-label="Research sections">${views.map(view=>button(view,()=>{active=view;ctx.refresh()},active===view?'primary':'')).join('')}</nav>`
 if(active==='Dashboard'||active==='Research Analytics')return `<div class="stack"><section class="panel"><h2>Research Mission Control</h2><p class="muted">Private research inventory, progress and evidence. Use the sections below to manage your workflow.</p>${nav}</section>${overview(ctx,summary,active==='Research Analytics')}</div>`
 const def=definitions[active],actions=[],chunks=[]
 if(def.base){
  const records=rows.filter(r=>r.type===def.base),verifiedIds=new Set([...summary.papers,...summary.datasets].map(e=>e.record.id))
  actions.push(button('Add '+def.base.toLowerCase(),()=>ctx.edit(def.base),'primary'))
  if(def.base==='Paper'){actions.push(button('Import BibTeX',()=>importedBib(ctx)));if(records.length)actions.push(button('Export all paper references',()=>bibDownload(records)))}
  chunks.push(section(def.base+' records',filters(ctx,records,active)+(records.map(r=>baseCard(ctx,r,verifiedIds.has(r.id))).join('')||empty('No '+def.base.toLowerCase()+' records yet.',esc)),esc))
 }
 if(def.kind){
  actions.push(button('New '+def.kind.toLowerCase(),()=>editMetadata(ctx,def.kind),def.base?'':'primary'))
  if(['Result','Manuscript','Literature'].includes(def.kind))actions.push(button('Upload supporting document',()=>ctx.edit('Document')))
  const entries=rows.filter(isResearchNote).map(row=>({row,data:parseResearchNote(row),valid:!!parseResearchNote(row,rows)})).filter(item=>item.data?.kind===def.kind)
  chunks.push(section(def.kind+' records',entries.map(item=>noteCard(ctx,item)).join('')||empty('No '+def.kind.toLowerCase()+' records yet.',esc),esc))
  if(def.kind==='Evidence'){
   const invalid=rows.filter(row=>isResearchNote(row)&&!parseResearchNote(row))
   if(invalid.length)chunks.push(section('Malformed structured records (not counted)',invalid.map(row=>`<div class="item"><span class="grow">${esc(row.title)}</span>${button('Remove invalid record',()=>ctx.remove(row),'danger')}</div>`).join(''),esc))
   if(summary.conflicts.length)chunks.push(section('Conflicting evidence (not counted)',summary.conflicts.map(item=>`<div class="item"><div class="grow">${esc(rows.find(r=>r.id.toLowerCase()===item.id)?.title||'Unresolved record')}<p class="muted">${esc(item.reason)}</p></div></div>`).join(''),esc))
  }
 }
 return `<div class="stack"><section class="panel stack"><h2>Research Mission Control</h2>${nav}<h3>${esc(active)}</h3><p class="muted">${esc(def.hint)}</p><div class="row">${actions.join('')}</div></section>${chunks.join('')}</div>`
}
