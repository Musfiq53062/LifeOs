import {restorePlan} from './backup.js'
import {batch} from './store.js'

import {assertImportedRecord,assertImportReferences,referenceTypes,safeURL,validDate,validTimestamp} from './validation.js'

// Profile packs are a private, additive import, never a public profile or automatic overwrite.
const refs=Object.keys(referenceTypes)
const canonical=id=>id.toLowerCase()
const norm=v=>String(v??'').normalize('NFC').trim().replace(/\s+/g,' ').toLowerCase()
const urlKey=v=>{
 if(!safeURL(v))return ''
 const u=new URL(v)
 const path=u.pathname.replace(/\/$/,'')
 return u.host+(u.hostname==='github.com'?path.toLowerCase():path)+u.search+u.hash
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
export function profilePlan(snapshot,existing){
 if(snapshot?.format!=='lifeos-profile-1'||Object.keys(snapshot).some(k=>!['format','records','exportedAt'].includes(k))||Object.hasOwn(snapshot,'exportedAt')&&!validDate(snapshot.exportedAt)&&!validTimestamp(snapshot.exportedAt)||!Array.isArray(snapshot.records)||!snapshot.records.length||snapshot.records.length>200)throw Error('Choose a private LifeOS profile pack with 1–200 records.')
 const ids=new Set(),resolved=new Map(),added=[],skipped=[],seenRecords=[],mapped=new Set()
 for(const raw of snapshot.records){
  assertImportedRecord(raw,{profile:true})
  const r={...raw,id:canonical(raw.id)}
  if(ids.has(r.id)||seenRecords.some(a=>same(a,r)))throw Error('Duplicate record in profile pack: '+r.title)
  ids.add(r.id);seenRecords.push(r)
  const direct=existing.find(x=>canonical(x.id)===r.id)
  if(direct&&direct.type!==r.type)throw Error('A profile ID belongs to a different record type.')
  const matches=existing.filter(x=>canonical(x.id)===r.id||same(x,r))
  if(matches.length>1)throw Error('Multiple existing matches for '+r.title+'. Resolve duplicates before importing.')
  if(matches.length){
   const match=matches[0]
   if(mapped.has(canonical(match.id)))throw Error('Multiple imported records match the same existing record.')
   mapped.add(canonical(match.id));resolved.set(r.id,match.id);skipped.push({record:r,existing:match})
  }else{resolved.set(r.id,r.id);added.push(r)}
 }
 // Validate even skipped records, then remap references of new records only.
 assertImportReferences(seenRecords,existing)
 const existingIds=new Map(existing.map(r=>[canonical(r.id),r.id]))
 const mapId=id=>resolved.get(canonical(id))||existingIds.get(canonical(id))||canonical(id)
 const remapped=added.map(r=>{
  const value={...r}
  for(const k of refs)if(value[k])value[k]=mapId(value[k])
  if(value.linkedIds)value.linkedIds=[...new Set(value.linkedIds.map(mapId))]
  return value
 })
 assertImportReferences(remapped,existing)
 if(!remapped.length)return {items:[],count:0,skipped,added:[]}
 const plan=restorePlan({format:'lifeos-1',records:remapped},existing)
 return {...plan,added:remapped,skipped}
}

export function profileImportDialog(ctx){
 const modal=document.querySelector('#modal')
 modal.innerHTML='<form class="stack"><div class="spread"><h2>Import private profile</h2><button type="button">Cancel</button></div><p>Choose a reviewed profile pack. It stays inside this signed-in workspace. Existing records are preserved; matching records are skipped, and new links are mapped to the existing records.</p><label>Private profile pack<input name="file" type="file" required accept=".json,application/json"></label><p role="status"></p><div class="dialog-list" data-review></div><button class="primary" disabled>Import new records</button></form>'
 const form=modal.querySelector('form'),input=form.elements.file,status=form.querySelector('[role=status]'),submit=form.querySelector('.primary'),review=form.querySelector('[data-review]')
 let plan,snapshot,active=true,loading=false
 modal.addEventListener("close",()=>{active=false;plan=snapshot=null},{once:true})
 modal.addEventListener("cancel",e=>{if(loading)e.preventDefault()})
 form.querySelector('[type=button]').onclick=()=>{if(!loading)modal.close()}
 input.onchange=async()=>{
  plan=snapshot=null;submit.disabled=true;review.replaceChildren();status.textContent=""
  const file=input.files[0]
  if(!file)return
  try{
   if(file.size>1024*1024)throw Error('Choose a profile pack up to 1 MiB.')
   const parsed=JSON.parse(await file.text())
   if(!active||file!==input.files[0])return
   snapshot=parsed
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
  }catch(e){if(active&&file===input.files[0])status.textContent=e instanceof SyntaxError?'Invalid JSON file.':e.message}
 }
 form.onsubmit=async e=>{
  e.preventDefault()
  if(!active||!plan?.count||submit.disabled||loading)return
  try{
   loading=true;submit.disabled=input.disabled=true;status.textContent='Checking current workspace…'
   const fresh=ctx.latestRows?await ctx.latestRows():ctx.rows
   const latest=profilePlan(snapshot,fresh)
   if(JSON.stringify(latest.items)!==JSON.stringify(plan.items)){plan=null;throw Error('Workspace changed. Select the profile pack again to review updated matches.')}
   if(!confirm('Add '+plan.count+' private profile records to this account?')){status.textContent='Import cancelled.';return}
   status.textContent='Importing…'
   await batch(plan.items);location.reload()
  }catch(error){if(active)status.textContent=error.message}
  finally{loading=false;if(active){submit.disabled=!plan?.count;input.disabled=false}}
 }
 modal.showModal()
}
