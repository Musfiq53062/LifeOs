import {assertStructuredNote} from './structured-notes.js'
import {encode} from './records.js'
import {assertImportedRecord,assertImportReferences,referenceTypes,validDate,validTimestamp} from './validation.js'
import {batch,fileHistory,busy,changed} from './store.js'
import {BACKUP_FORMAT,MAX_BACKUP_BYTES,MAX_ENCRYPTED_FILE_BYTES,encryptBackup,decryptBackup,inspectEncryptedBackup} from './backup-crypto.js'

const links=Object.keys(referenceTypes)
function normalizeRecord(row){
 const value={...row,id:row.id.toLowerCase()}
 for(const key of links)if(value[key])value[key]=value[key].toLowerCase()
 if(Array.isArray(value.linkedIds))value.linkedIds=value.linkedIds.map(id=>id.toLowerCase())
 return value
}
export function restorePlan(snapshot,existing){
 if(!Array.isArray(snapshot)&&(!snapshot||Object.keys(snapshot).some(k=>!['format','exportedAt','records'].includes(k))||Object.hasOwn(snapshot,'exportedAt')&&!validDate(snapshot.exportedAt)&&!validTimestamp(snapshot.exportedAt)))throw Error('Invalid backup envelope.')
 const input=Array.isArray(snapshot)?snapshot:snapshot?.format==='lifeos-1'?snapshot.records:null
 if(!Array.isArray(input)||!input.length||input.length>1000)throw Error('Choose a LifeOS backup with 1–1,000 records.')
 const existingRows=existing.map(normalizeRecord),existingById=new Map(existingRows.map(r=>[r.id,r]))
 const ids=new Set(existingById.keys()),seen=new Set(),records=[]
 let settings=0
 for(const row of input){
  assertImportedRecord(row)
  assertStructuredNote(row)
  const value=normalizeRecord(row)
  if(seen.has(value.id))throw Error('Invalid or duplicate record in this backup.')
  if(ids.has(value.id)&&existingById.get(value.id).type!==value.type)throw Error('A backup ID belongs to a different record type.')
  if(value.type==='Preferences'&&++settings>1)throw Error('Duplicate preferences in this backup.')
  seen.add(value.id);records.push(value)
 }
 assertImportReferences(records,existingRows)
 const hasSettings=existingRows.some(r=>r.type==='Preferences')
 const pending=records.filter(row=>!ids.has(row.id)&&!(hasSettings&&row.type==='Preferences'))
 // Restore voided entries first so an active replacement does not block them.
 pending.sort((a,b)=>Number(Boolean(b.voidedAt))-Number(Boolean(a.voidedAt)))
 const items=[],relink=[],voided=[]
 let count=0
 while(pending.length){
  const n=pending.length
  const ready=new Set(ids)
  for(const row of pending.slice()){
   if(links.some(key=>row[key]&&!ready.has(row[key])))continue
   if((row.linkedIds||[]).some(id=>!ids.has(id)&&!seen.has(id)))throw Error('A linked record is missing.')
   const versions=row.type==='Document'?row.versions.slice().reverse():[undefined]
   for(const [i,attachment] of versions.entries()){
     const item=encode({...row,attachment,linkedIds:[]},i||undefined)
     items.push(item)
   }
   if(row.linkedIds?.length)relink.push(encode({...row,attachment:undefined},versions.length))
   if(row.type==='Transaction'&&row.voidedAt)voided.push(encode(row,1))
   ids.add(row.id)
   pending.splice(pending.indexOf(row),1)
   count++
  }
  if(n===pending.length)throw Error('Resolve missing or circular references before restoring.')
 }
 // Reapply voids before inserting live transactions with the same description.
 const commands=items.flatMap(item=>{
   const undo=voided.find(v=>v.id===item.id)
   return undo?[item,undo]:[item]
 }).concat(relink)
 if(commands.length>1000)throw Error('Too many versions or links for one restore.')
 return {items:commands,count,skipped:records.length-count}
}
export function downloadFile(name,content,type){
 const link=document.createElement('a')
 link.href=URL.createObjectURL(new Blob([content],{type}))
 link.download=name
 link.click()
 setTimeout(()=>URL.revokeObjectURL(link.href),30000)
}
// Fetch private records and document versions using the existing authenticated API.
// Do not persist passphrases, derived keys, plaintext archives, or encrypted copies on the server.
async function collectBackup(ctx,stillOpen){
 const source=ctx.latestRows?await ctx.latestRows():ctx.rows
 if(!stillOpen())return null
 if(!source.length||source.length>1000)throw Error('A restorable backup needs 1–1,000 records.')
 const records=[]
 // Count encoded bytes during collection to avoid collecting arbitrarily large histories.
 const encoder=new TextEncoder()
 let bytes=128
 for(const row of [...source]){
  if(!stillOpen())return null
  const record=row.type==='Document'?{...row,versions:await fileHistory(row.id)}:{...row}
  if(!stillOpen())return null
  bytes+=encoder.encode(JSON.stringify(record)).length+1
  if(bytes>MAX_BACKUP_BYTES)throw Error('Backup exceeds the 24 MiB restore limit.')
  records.push(record)
 }
 // Document histories may be fetched over several requests. Reject a stale export.
 if(ctx.latestRows&&(busy()||await changed()))throw Error('Workspace changed during export. Close other editing sessions and retry.')
 if(!stillOpen())return null
 const snapshot={format:'lifeos-1',exportedAt:new Date().toISOString(),records}
 // A successful export should be restorable within the supported revision limits.
 restorePlan(snapshot,[])
 return snapshot
}
export function exportBackup(ctx){
 const modal=document.querySelector('#modal')
 modal.innerHTML='<form class="stack" autocomplete="off"><div class="spread"><h2>Export encrypted backup</h2><button type="button">Cancel</button></div><p>All private records and document versions are encrypted in this browser. Use a unique passphrase of 12–256 characters. Keep it somewhere safe: LifeOS cannot recover it. The passphrase is not uploaded or stored.</p><label>Backup passphrase<input type="password" name="passphrase" minlength="12" maxlength="256" autocomplete="off" required></label><label>Confirm backup passphrase<input type="password" name="confirmation" minlength="12" maxlength="256" autocomplete="off" required></label><p role="status" aria-live="polite"></p><button class="primary">Create encrypted backup</button></form>'
 const form=modal.querySelector('form'),pass=form.elements.passphrase,confirmation=form.elements.confirmation
 const submit=form.querySelector('.primary'),status=form.querySelector('[role=status]')
 let active=true
 function clear(){pass.value='';confirmation.value=''}
 const stillOpen=()=>active&&modal.open&&modal.contains(form)
 modal.addEventListener('close',()=>{active=false;clear()},{once:true})
 form.querySelector('[type=button]').onclick=()=>{active=false;clear();modal.close()}
 form.onsubmit=async e=>{
  e.preventDefault()
  if(submit.disabled||!stillOpen())return
  let phrase=pass.value
  if(phrase.length<12||phrase.length>256){status.textContent='Use a backup passphrase between 12 and 256 characters.';return}
  if(phrase!==confirmation.value){status.textContent='The passphrases do not match.';return}
  clear();submit.disabled=pass.disabled=confirmation.disabled=true;status.textContent='Collecting private records and encrypting locally…'
  try{
   const snapshot=await collectBackup(ctx,stillOpen)
   if(!snapshot||!stillOpen())return
   const encrypted=await encryptBackup(snapshot,phrase)
   if(!stillOpen())return
   downloadFile('lifeos-'+ctx.today+'.lifeos.json',JSON.stringify(encrypted),'application/json')
   active=false;modal.close();ctx.toast('Encrypted backup download started.')
  }catch(err){if(stillOpen()){status.textContent=err.message;submit.disabled=pass.disabled=confirmation.disabled=false}}
  finally{phrase='';clear()}
 }
 modal.showModal()
}
export function restoreDialog(ctx){
 const modal=document.querySelector('#modal')
 modal.innerHTML='<form class="stack" autocomplete="off"><div class="spread"><h2>Restore a backup</h2><button type="button" data-cancel>Cancel</button></div><p>Only missing records are added. Existing records and preferences are preserved. Choose your own trusted backup. Restored entries receive new audit timestamps.</p><label>LifeOS backup file<input name="file" type="file" required accept=".json,application/json"></label><div data-unlock hidden><label>Backup passphrase<input name="passphrase" type="password" minlength="12" maxlength="256" autocomplete="off"></label><button type="button" data-decrypt>Unlock backup</button></div><p role="status" aria-live="polite"></p><p data-warning hidden>Warning: this is a legacy plaintext backup. Its contents are not encrypted or authenticated. Restore only if you trust the file and keep it private.</p><div class="dialog-list" data-preview aria-label="Records to restore"></div><button class="primary" disabled>Restore missing records</button></form>'
 const form=modal.querySelector('form'),input=form.elements.file,status=form.querySelector('[role=status]'),submit=form.querySelector('.primary')
 const unlock=form.querySelector('[data-unlock]'),password=form.elements.passphrase,decrypt=form.querySelector('[data-decrypt]')
 const warning=form.querySelector('[data-warning]'),preview=form.querySelector('[data-preview]')
 let plan,envelope,reviewedSnapshot,legacy=false,generation=0,active=true,restoring=false
 const current=token=>active&&modal.open&&modal.contains(form)&&token===generation
 const clear=()=>{
  generation++;plan=null;envelope=null;reviewedSnapshot=null;legacy=false;password.value='';unlock.hidden=true
  decrypt.disabled=password.disabled=false;warning.hidden=true;submit.disabled=true;preview.replaceChildren()
 }
 const guardCancel=e=>{if(restoring)e.preventDefault()}
 modal.addEventListener('cancel',guardCancel)
 modal.addEventListener('close',()=>{active=false;clear();modal.removeEventListener('cancel',guardCancel)},{once:true})
 form.querySelector('[data-cancel]').onclick=()=>{if(!restoring){active=false;clear();modal.close()}}
 function showPlan(snapshot){
  plan=restorePlan(snapshot,ctx.rows);reviewedSnapshot=snapshot
  const ids=new Set()
  for(const item of plan.items){
   if(ids.has(item.id))continue
   ids.add(item.id)
   const line=document.createElement('div');line.className='item';line.textContent=item.type+' · '+item.title
   preview.append(line)
  }
  status.textContent=plan.count+' to restore · '+plan.skipped+' already present · '+plan.items.length+' changes'
  submit.disabled=!plan.count
 }
 input.onchange=async()=>{
  clear()
  const token=generation,file=input.files[0]
  status.textContent=''
  if(!file)return
  try{
   if(file.size>MAX_ENCRYPTED_FILE_BYTES)throw Error('Choose a backup up to 24 MiB plaintext (about 32 MiB encrypted).')
   const text=await file.text()
   if(!current(token)||file!==input.files[0])return
   const snapshot=JSON.parse(text)
   if(snapshot?.format===BACKUP_FORMAT){
    inspectEncryptedBackup(snapshot)
    envelope=snapshot;unlock.hidden=false;status.textContent='Encrypted backup selected. Unlock it locally to review the records.'
    password.focus()
   }else{
    if(file.size>MAX_BACKUP_BYTES)throw Error('Choose a plaintext backup up to 24 MiB.')
    legacy=true;warning.hidden=false;showPlan(snapshot)
   }
  }catch(e){if(current(token))status.textContent=e instanceof SyntaxError?'Invalid JSON file.':e.message}
 }
 decrypt.onclick=async()=>{
  if(!envelope||decrypt.disabled)return
  const token=generation
  let phrase=password.value
  if(phrase.length<12||phrase.length>256){status.textContent='Enter the original backup passphrase (12–256 characters).';return}
  password.value='';decrypt.disabled=password.disabled=true;status.textContent='Unlocking and authenticating backup locally…'
  try{
   const snapshot=await decryptBackup(envelope,phrase)
   if(!current(token))return
   showPlan(snapshot);unlock.hidden=true;envelope=null
  }catch(err){if(current(token)){status.textContent=err.message;decrypt.disabled=password.disabled=false}}
  finally{phrase='';if(current(token))password.value=''}
 }
 password.onkeydown=e=>{if(e.key==='Enter'){e.preventDefault();decrypt.click()}}
 form.onsubmit=async e=>{
  e.preventDefault()
  if(!plan?.count||submit.disabled||restoring)return
  restoring=true;submit.disabled=input.disabled=true;form.querySelector('[data-cancel]').disabled=true
  status.textContent='Checking current workspace…'
  try{
   const fresh=ctx.latestRows?await ctx.latestRows():ctx.rows
   const latest=restorePlan(reviewedSnapshot,fresh)
   if(JSON.stringify(latest.items)!==JSON.stringify(plan.items)){
    preview.replaceChildren();plan=null;showPlan(reviewedSnapshot)
    status.textContent+=' · Workspace changed; review the updated preview.'
    return
   }
   if(!confirm((legacy?'This is an unencrypted legacy backup. Only continue if you trust it. ':'')+'Add '+plan.count+' records to this workspace? Existing records will be preserved.')){status.textContent='Restore cancelled.';return}
   status.textContent='Restoring…'
   await batch(plan.items);location.reload()
  }catch(e){if(active)status.textContent=e.message}
  finally{restoring=false;if(active){submit.disabled=!plan?.count;input.disabled=false;form.querySelector('[data-cancel]').disabled=false}}
 }
 modal.showModal()
}
