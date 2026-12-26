import {encode} from './records.js'
import {validVersion} from './knowledge.js'
import {batch,fileHistory} from './store.js'

const types=new Set('Preferences Project Course Assessment Dataset Experiment Paper Application ProfileItem Task Event Note Document Account Budget SavingsGoal Subscription Transaction'.split(' '))
const uuid=/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i
const links=['projectId','courseId','datasetId','account','destination','subscription','parentId','dependencyId','linkId','applicationId']

export function restorePlan(snapshot,existing){
 const records=Array.isArray(snapshot)?snapshot:snapshot?.format==='lifeos-1'?snapshot.records:null
 if(!Array.isArray(records)||!records.length||records.length>1000)throw Error('Choose a LifeOS backup with 1–1,000 records.')
 const ids=new Set(existing.map(r=>r.id)),seen=new Set()
 const hasSettings=existing.some(r=>r.type==='Preferences')
 const pending=[]
 for(const row of records){
   if(!row||!types.has(row.type)||typeof row.id!=='string'||!uuid.test(row.id)||typeof row.title!=='string'||!row.title.trim()||seen.has(row.id))
     throw Error('Invalid or duplicate record in this backup.')
   seen.add(row.id)
   if(ids.has(row.id)||hasSettings&&row.type==='Preferences')continue
   if(row.type==='Preferences'&&row.widgets&&!Array.isArray(row.widgets))throw Error('Invalid widget settings.')
   if(row.linkedIds&&!Array.isArray(row.linkedIds))throw Error('Invalid record links.')
   if(row.type==='Document'&&(!Array.isArray(row.versions)||!row.versions.length||!row.versions.every(v=>v&&validVersion(v)&&v.size>0&&v.size<=5242880)))
     throw Error('The backup contains an invalid document version.')
   pending.push(row)
 }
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
export async function exportBackup(ctx){
 const records=[]
 for(const row of ctx.rows){
   records.push(row.type==='Document'?{...row,versions:await fileHistory(row.id)}:row)
 }
 const data=JSON.stringify({format:'lifeos-1',exportedAt:new Date().toISOString(),records})
 downloadFile('lifeos-'+ctx.today+'.json',data,'application/json')
}
export function restoreDialog(ctx){
 const modal=document.querySelector('#modal')
 modal.innerHTML='<form class="stack"><div class="spread"><h2>Restore a backup</h2><button type="button">Cancel</button></div><p>Only missing records are added. Existing records and preferences are preserved. Choose your own trusted backup. Restored entries receive new audit timestamps.</p><label>LifeOS JSON file<input name="file" type="file" required accept=".json,application/json"></label><p role="status"></p><button class="primary" disabled>Restore missing records</button></form>'
 const form=modal.querySelector('form'),input=form.elements.file,status=form.querySelector('[role=status]'),submit=form.querySelector('.primary')
 let plan
 form.querySelector('[type=button]').onclick=()=>modal.close()
 input.onchange=async()=>{
   submit.disabled=true
   plan=null
   const file=input.files[0]
   if(!file)return
   try{
     if(file.size>24*1024*1024)throw Error('Choose a backup up to 24 MiB.')
     const snapshot=JSON.parse(await file.text())
     if(file!==input.files[0])return
     plan=restorePlan(snapshot,ctx.rows)
     status.textContent=plan.count+' to restore · '+plan.skipped+' already present'
     submit.disabled=!plan.count
   }catch(e){status.textContent=e instanceof SyntaxError?'Invalid JSON file.':e.message}
 }
 form.onsubmit=async e=>{
   e.preventDefault()
   if(!plan?.count||submit.disabled||!confirm('Add '+plan.count+' records to this workspace?'))return
   submit.disabled=input.disabled=true
   status.textContent='Restoring…'
   try{await batch(plan.items);location.reload()}
   catch(e){status.textContent=e.message;submit.disabled=input.disabled=false}
 }
 modal.showModal()
}
