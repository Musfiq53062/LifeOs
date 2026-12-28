import {validFileVersion, referenceTypes} from './validation.js'

const lower=v=>String(v??'').normalize('NFKC').toLowerCase()
export const terms=q=>[...new Set(lower(q).match(/[\p{L}\p{N}\p{M}]+/gu)||[])]
const textKeys=['title','notes','abstract','tags','folder','filename','authors','doi','venue','status','date','category','organization','method','hypothesis','results','license','version']
export function searchIndex(rows){
 return rows.filter(r=>r.type!=='Preferences').map(row=>{
  const title=lower(row.title)
  const words=terms([row.type,...textKeys.map(k=>row[k])].join(' '));return {row,title,words:new Set(words),search:lower([row.type,...textKeys.map(k=>row[k])].join(' '))}
 })
}
export function searchRecords(index,{query='',type='',folder='',tag='',dateFrom='',dateTo=''}={}){
 const wanted=terms(query)
 return index.filter(({row,search})=>(!type||row.type===type)&&(!folder||lower(row.folder)===lower(folder))&&
 (!tag||String(row.tags||'').split(',').some(t=>lower(t.trim())===lower(tag)))&&
 (!dateFrom||(row.date&&row.date>=dateFrom))&&(!dateTo||(row.date&&row.date<=dateTo))&&wanted.every(t=>search.includes(t)))
 .map(item=>({row:item.row,score:wanted.reduce((sum,t)=>sum+(item.title.includes(t)?4:0)+(item.words.has(t)?2:1),0)}))
 .sort((a,b)=>b.score-a.score||(b.row.date||'').localeCompare(a.row.date||'')||String(a.row.title).localeCompare(String(b.row.title)))
}
// Traversal is undirected to show backlinks and forward links. No file body loads.
export function linkedRecords(rows,id,maxDepth=2){
 const byId=new Map(rows.filter(r=>r.id&&r.type!=='Preferences').map(r=>[r.id,r]))
 const edges=new Map([...byId.keys()].map(id=>[id,new Set()]))
 for(const r of byId.values())for(const target of [...(Array.isArray(r.linkedIds)?r.linkedIds:[]),...Object.keys(referenceTypes).map(k=>r[k])]){
   if(target===r.id||!byId.has(target))continue
   edges.get(r.id).add(target);edges.get(target).add(r.id)
 }
 if(!byId.has(id))return []
 const visited=new Set([id]), queue=[[id,0]],result=[]
 for(let n=0;n<queue.length;n++){
  const [current,depth]=queue[n];if(depth>=Math.min(5,maxDepth))continue
  for(const next of edges.get(current)){if(visited.has(next))continue;visited.add(next);queue.push([next,depth+1]);result.push({row:byId.get(next),depth:depth+1})}
 }
 return result
}
export function fileBytes(version){
 if(!validFileVersion(version))throw Error('Invalid file version or content.')
 return Uint8Array.from(atob(version.data.split(',')[1]),c=>c.charCodeAt(0))
}
export function extractText(version){
 const bytes=fileBytes(version),ext=version.name.split('.').pop().toLowerCase()
 if(!['txt','md'].includes(ext))return null
 return new TextDecoder('utf-8',{fatal:true}).decode(bytes)
}
export async function provenance(version){
 const bytes=fileBytes(version)
 if(!globalThis.crypto?.subtle)throw Error('Checksum needs a secure browser context.')
 const hash=new Uint8Array(await globalThis.crypto.subtle.digest('SHA-256',bytes))
 return {name:version.name,date:version.date,version:version.version,size:bytes.length,sha256:[...hash].map(n=>n.toString(16).padStart(2,'0')).join('')}
}
export async function compareVersions(before,after){
 const [a,b]=await Promise.all([provenance(before),provenance(after)])
 const oldText=extractText(before),newText=extractText(after)
 let textChanges=null
 if(oldText!==null&&newText!==null){
  const x=oldText.split('\n'),y=newText.split('\n')
  let prefix=0,suffix=0
  while(prefix<Math.min(x.length,y.length)&&x[prefix]===y[prefix])prefix++
  while(suffix<Math.min(x.length,y.length)-prefix&&x[x.length-1-suffix]===y[y.length-1-suffix])suffix++
  textChanges={startLine:prefix+1,removedCount:x.length-prefix-suffix,addedCount:y.length-prefix-suffix,
    removed:x.slice(prefix,x.length-suffix).slice(0,50),added:y.slice(prefix,y.length-suffix).slice(0,50)}
 }
 return {before:a,after:b,identical:a.sha256===b.sha256,textChanges}
}
