import {restorePlan} from './backup.js'
import {batch} from './store.js'

// Profile packs are a private, additive import, never a public profile or automatic overwrite.
const uuid=/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i
const fields={
 Project:'status category date repository demo tags',
 Paper:'authors doi venue year entry status date abstract tags team url projectId',
 Dataset:'version license url tags projectId',
 Experiment:'datasetId date hypothesis method results url projectId',
 Application:'organization status date interview followup url projectId',
 ProfileItem:'kind version url tags projectId',
 Task:'status priority date projectId category repeat parentId dependencyId minutes tags applicationId',
 Event:'date time end repeat until category projectId linkId applicationId',
 Assessment:'kind date status grade courseId projectId',
 Note:'tags linkedIds'
}
const refs=['projectId','datasetId','parentId','dependencyId','applicationId','linkId','courseId']
const norm=v=>String(v??'').normalize('NFC').trim().replace(/\s+/g,' ').toLowerCase()
const urlKey=v=>{
 try{const u=new URL(v);if(!['https:','http:'].includes(u.protocol)||u.username||u.password)return '';return (u.hostname+u.pathname).replace(/\/$/,'').toLowerCase()}
 catch{return ''}
}
const key=r=>[r.type,norm(r.title),r.type==='Application'?norm(r.organization):r.type==='ProfileItem'?norm(r.kind):r.type==='Event'?[r.date,r.time].join('|'):r.type==='Assessment'?r.date:''].join('|')
const doi=r=>norm(r.doi).replace(/^https?:\/\/(?:dx\.)?doi\.org\//,'')
function same(a,b){
 if(a.type!==b.type)return false
 if(key(a)===key(b))return true
 if(a.type==='Paper'&&doi(a)&&doi(a)===doi(b))return true
 if(a.type==='Dataset'&&urlKey(a.url)&&urlKey(a.url)===urlKey(b.url))return true
 return a.type==='Project'&&urlKey(a.repository)&&urlKey(a.repository)===urlKey(b.repository)
}
function assertRecord(r){
 if(!r||!Object.hasOwn(fields,r.type)||typeof r.id!=='string'||!uuid.test(r.id)||typeof r.title!=='string'||!r.title.trim()||r.title.length>250)throw Error('Invalid profile record.')
 const allowed=new Set(['id','type','title','notes',...fields[r.type].split(' ')])
 for(const [k,v] of Object.entries(r)){
  if(!allowed.has(k))throw Error('Unsupported profile field: '+k)
  if(v==null)continue
  if(k==='linkedIds'){if(!Array.isArray(v)||v.some(id=>typeof id!=='string'||!uuid.test(id)))throw Error('Invalid note links.');continue}
  if(typeof v!=='string'&&typeof v!=='number')throw Error('Invalid profile field value.')
  if(typeof v==='number'&&!Number.isFinite(v))throw Error('Invalid numeric field.')
  if(['url','repository','demo'].includes(k)&&v&&!urlKey(v))throw Error('Use a public HTTP(S) link without credentials.')
  if(refs.includes(k)&&v&&(!uuid.test(v)))throw Error('Invalid record reference.')
  if(['date','interview','followup','until'].includes(k)&&v&&(!/^\d{4}-\d{2}-\d{2}$/.test(v)||!Number.isFinite(Date.parse(v))))throw Error('Invalid profile date.')
 }
 if(r.type==='Application'&&!String(r.organization||'').trim())throw Error('An application needs an organization.')
 if(r.type==='Event'&&(!r.date||!/^\d{2}:\d{2}$/.test(r.time)||!/^\d{2}:\d{2}$/.test(r.end)||r.time>=r.end))throw Error('An event needs a valid date and time range.')
}
export function profilePlan(snapshot,existing){
 if(snapshot?.format!=='lifeos-profile-1'||!Array.isArray(snapshot.records)||!snapshot.records.length||snapshot.records.length>200)throw Error('Choose a private LifeOS profile pack with 1–200 records.')
 const ids=new Set(),resolved=new Map(),added=[],skipped=[],seenRecords=[]
 for(const r of snapshot.records){
  assertRecord(r)
  if(ids.has(r.id)||seenRecords.some(a=>same(a,r)))throw Error('Duplicate record in profile pack: '+r.title)
  ids.add(r.id);seenRecords.push(r)
  const direct=existing.find(x=>x.id===r.id)
  if(direct&&direct.type!==r.type)throw Error('A profile ID belongs to a different record type.')
  const matches=direct?[direct]:existing.filter(x=>same(x,r))
  if(matches.length>1)throw Error('Multiple existing matches for '+r.title+'. Resolve duplicates before importing.')
  if(matches.length){resolved.set(r.id,matches[0].id);skipped.push({record:r,existing:matches[0]})}
  else{resolved.set(r.id,r.id);added.push(r)}
 }
 const remapped=added.map(r=>{
  const value={...r}
  for(const k of refs)if(value[k]&&resolved.has(value[k]))value[k]=resolved.get(value[k])
  if(value.linkedIds)value.linkedIds=[...new Set(value.linkedIds.map(i=>resolved.get(i)||i))]
  return value
 })
 if(!remapped.length)return {items:[],count:0,skipped,added:[]}
 const plan=restorePlan({format:'lifeos-1',records:remapped},existing)
 return {...plan,added:remapped,skipped}
}

export function profileImportDialog(ctx){
 const modal=document.querySelector('#modal')
 modal.innerHTML='<form class="stack"><div class="spread"><h2>Import private profile</h2><button type="button">Cancel</button></div><p>Choose a reviewed profile pack. It stays inside this signed-in workspace. Existing records are preserved; matching records are skipped, and new links are mapped to the existing records.</p><label>Private profile pack<input name="file" type="file" required accept=".json,application/json"></label><p role="status"></p><div class="dialog-list" data-review></div><button class="primary" disabled>Import new records</button></form>'
 const form=modal.querySelector('form'),input=form.elements.file,status=form.querySelector('[role=status]'),submit=form.querySelector('.primary'),review=form.querySelector('[data-review]')
 let plan
 form.querySelector('[type=button]').onclick=()=>modal.close()
 input.onchange=async()=>{
  plan=null;submit.disabled=true;review.replaceChildren()
  const file=input.files[0]
  if(!file)return
  try{
   if(file.size>1024*1024)throw Error('Choose a profile pack up to 1 MiB.')
   const snapshot=JSON.parse(await file.text())
   if(file!==input.files[0])return
   plan=profilePlan(snapshot,ctx.rows)
   status.textContent=plan.count+' new records · '+plan.skipped.length+' existing matches'
   for(const [label,records] of [['New',plan.added],['Preserved',plan.skipped.map(x=>x.record)]]){
    for(const r of records){
     const line=document.createElement('div');line.className='item'
     const content=document.createElement('span');content.textContent=label+' · '+r.type+' · '+r.title
     line.append(content);review.append(line)
    }
   }
   submit.disabled=!plan.count
  }catch(e){status.textContent=e instanceof SyntaxError?'Invalid JSON file.':e.message}
 }
 form.onsubmit=async e=>{
  e.preventDefault()
  if(!plan?.count||submit.disabled||!confirm('Add '+plan.count+' private profile records to this account?'))return
  submit.disabled=input.disabled=true;status.textContent='Importing…'
  try{await batch(plan.items);location.reload()}
  catch(error){status.textContent=error.message;submit.disabled=input.disabled=false}
 }
 modal.showModal()
}
