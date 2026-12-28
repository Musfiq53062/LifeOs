// Shared import checks: no coercion of arbitrary objects, dates, links or file payloads.
export const uuid=/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i
const plain=v=>v!==null&&typeof v==='object'&&!Array.isArray(v)&&[Object.prototype,null].includes(Object.getPrototypeOf(v))
const blank=v=>v==null||v===''
export const validDate=v=>typeof v==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(v)&&v.slice(0,4)!=='0000'&&Number.isFinite(Date.parse(v))&&new Date(v).toISOString().slice(0,10)===v
export const validTime=v=>typeof v==='string'&&/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(v)
export const validTimestamp=v=>typeof v==='string'&&validDate(v.slice(0,10))&&/^\d{4}-\d{2}-\d{2}T(?:[01]\d|2[0-3]):[0-5]\d:[0-5]\d(?:\.\d{1,6})?(?:Z|[+-](?:[01]\d|2[0-3]):[0-5]\d)$/.test(v)&&Number.isFinite(Date.parse(v))
const sensitive=/^(?:.*(?:token|password|secret|signature|credential|api[-_]?key|access[-_]?key).*|auth|key)$/i
export function safeURL(value){
 if(typeof value!=='string'||value.length>4096||/[\x00-\x20\x7f\\]/.test(value)||!/^https?:\/\//i.test(value))return false
 try{
  const u=new URL(value)
  const host=u.hostname.toLowerCase().replace(/\.$/,'')
  if(!['http:','https:'].includes(u.protocol)||u.username||u.password||!host.includes('.')||host.startsWith('[')||/^(?:localhost|.*\.(?:localhost|local|internal))$/.test(host)||/^\d+\.\d+\.\d+\.\d+$/.test(host))return false
  if([...u.searchParams.keys()].some(k=>sensitive.test(k))||[...new URLSearchParams(u.hash.slice(1)).keys()].some(k=>sensitive.test(k)))return false
  return true
 }catch{return false}
}

export const fileFormats=Object.freeze({
 pdf:'application/pdf',txt:'text/plain',md:'text/markdown',
 png:'image/png',jpg:'image/jpeg',jpeg:'image/jpeg',webp:'image/webp',gif:'image/gif',
 docx:'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
 xlsx:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
 pptx:'application/vnd.openxmlformats-officedocument.presentationml.presentation'
})
const safeName=v=>typeof v==='string'&&v.length>0&&v.length<=255&&!/[\x00-\x1f\x7f/\\]/.test(v)&&v.trim()===v&&v!=='.'&&v!=='..'
export function validFileVersion(v,{requireSize=true}={}){
 if(!plain(v)||!safeName(v.name)||typeof v.data!=='string')return false
 if(Object.keys(v).some(k=>!['name','data','size','date','version'].includes(k)))return false
 if(!blank(v.date)&&!validDate(v.date))return false
 if(v.version!=null&&(!Number.isInteger(v.version)||v.version<1))return false
 const ext=v.name.split('.').pop().toLowerCase(),mime=fileFormats[ext]
 if(!Object.hasOwn(fileFormats,ext)||!v.data.startsWith('data:'+mime+';base64,'))return false
 const encoded=v.data.slice(mime.length+13)
 if(encoded.length>Math.ceil(5242880/3)*4||!encoded.length||encoded.length%4||!/^[A-Za-z0-9+/]+={0,2}$/.test(encoded))return false
 try{
  const bytes=atob(encoded)
  if(!bytes.length||bytes.length>5242880||btoa(bytes)!==encoded||
    (requireSize||v.size!==undefined)&&(!Number.isInteger(v.size)||v.size!==bytes.length))return false
  if(ext==='txt'||ext==='md'){new TextDecoder('utf-8',{fatal:true}).decode(Uint8Array.from(bytes,c=>c.charCodeAt(0)));return !bytes.includes('\0')}
  if(ext==='pdf')return bytes.startsWith('%PDF-')
  if(ext==='png')return bytes.startsWith('\x89PNG\r\n\x1a\n')
  if(ext==='jpeg'||ext==='jpg')return bytes.startsWith('\xff\xd8\xff')
  if(ext==='gif')return bytes.startsWith('GIF87a')||bytes.startsWith('GIF89a')
  if(ext==='webp')return bytes.startsWith('RIFF')&&bytes.slice(8,12)==='WEBP'
  return bytes.startsWith('PK\x03\x04')
 }catch{return false}
}

export const profileFields=Object.freeze({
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
})
const fields={...profileFields,
 Course:'credits points scale semester schedule institution program projectId',
 Note:'folder tags projectId date linkedIds',Document:'folder tags projectId date linkedIds filename versions',
 Preferences:'name timezone currency theme widgets options',
 Task:profileFields.Task+' completions',
 Account:'currency',Budget:'currency date category amount',SavingsGoal:'currency date account amount',
 Subscription:'currency account category amount kind',Transaction:'currency kind date account destination category amount subscription recordedAt voidedAt'
}
export const referenceTypes=Object.freeze({projectId:['Project'],datasetId:['Dataset'],parentId:['Task'],dependencyId:['Task'],applicationId:['Application'],linkId:['Task','Course'],courseId:['Course'],account:['Account'],destination:['Account'],subscription:['Subscription']})
const enumValues={
 Project:{status:['Active','Planned','On hold','Completed'],category:['Personal','Academic','Research','Software']},
 Task:{status:['To do','In progress','Done'],priority:['High','Medium','Low'],category:['Task','Milestone','Goal','Habit'],repeat:['Never','Daily','Weekly']},
 Event:{repeat:['Never','Daily','Weekly','Monthly']},
 Assessment:{kind:['Assignment','Quiz','Exam','Lab','Other'],status:['Upcoming','Submitted','Graded']},
 Paper:{status:['Reading','Reviewed','Idea','Draft','Submitted','Accepted','Published','Rejected'],entry:['article','inproceedings','book','misc']},
 Application:{status:['Saved','Applied','Interview','Offer','Accepted','Rejected','Withdrawn']},
 ProfileItem:{kind:['CV version','Skill','Achievement','Certification','Goal','Portfolio']},
 Preferences:{theme:['Dark','Light','System']},
 Subscription:{kind:['Expense','Income']},Transaction:{kind:['Expense','Income','Transfer']}
}
const numberValue=(v,min,max,integer=false)=>(typeof v==='number'||typeof v==='string'&&/^(?:0|[1-9]\d*)(?:\.\d+)?$/.test(v))&&Number.isFinite(Number(v))&&Number(v)>=min&&Number(v)<=max&&(!integer||Number.isInteger(Number(v)))
const currencies=new Set(['BDT','USD','EUR','GBP','INR','CAD','AUD','SGD','JPY','KWD'])
const widgets=new Set(['Focus','Tasks','Calendar','Projects','Finance','Deadlines','Academics','Research'])
const validAmount=(v,currency)=>{
 if(typeof v!=='number'&&typeof v!=='string'||typeof v==='number'&&(!Number.isFinite(v)||!Number.isSafeInteger(Math.round(v*1000))))return false
 const raw=String(v),parts=raw.split('.')
 return /^\d{1,16}(?:\.\d+)?$/.test(raw)&&Number(v)>0&&(parts[1]?.length||0)<=(currency==='JPY'?0:currency==='KWD'?3:2)
}
const textValue=(v,max=100000)=>typeof v==='string'&&v.length<=max&&!v.includes('\0')
const uniqueArray=(v,predicate)=>Array.isArray(v)&&v.length<=1000&&v.every(predicate)&&new Set(v.map(x=>String(x).toLowerCase())).size===v.length
function validOptions(v){
 if(!plain(v))return false
 return Object.entries(v).every(([k,x])=>{
  if(k==='alerts')return typeof x==='boolean'
  if(k==='start'||k==='end')return x===''||validTime(x)
  if(k==='lastAlert')return validDate(x)
  if(k==='read')return uniqueArray(x,y=>textValue(y,500))
  if(k==='scholarship')return plain(x)&&Object.entries(x).every(([p,z])=>p==='title'?textValue(z,250):['cgpa','credits'].includes(p)&&numberValue(z,0,100000))
  return false
 })
}
export function assertImportedRecord(r,{profile=false}={}){
 const schema=profile?profileFields:fields
 if(!plain(r)||!Object.hasOwn(schema,r.type)||typeof r.id!=='string'||!uuid.test(r.id)||!textValue(r.title,profile?250:500)||!r.title.trim())throw Error('Invalid imported record.')
 const allowed=new Set(['id','title','type','notes',...(profile?[]:['updatedAt']),...schema[r.type].split(' ')])
 for(const [k,v] of Object.entries(r)){
  if(!allowed.has(k))throw Error('Unsupported '+(profile?'profile':'backup')+' field: '+k)
  if(blank(v))continue
  let valid
  if(k==='linkedIds')valid=uniqueArray(v,x=>typeof x==='string'&&uuid.test(x))
  else if(k==='completions')valid=uniqueArray(v,validDate)
  else if(k==='versions')valid=Array.isArray(v)&&v.length>0&&v.length<=1000&&v.every(x=>validFileVersion(x)&&validDate(x.date))
  else if(k==='widgets')valid=uniqueArray(v,x=>widgets.has(x))
  else if(k==='options')valid=validOptions(v)
  else if(['url','repository','demo'].includes(k))valid=safeURL(v)
  else if(Object.hasOwn(referenceTypes,k))valid=typeof v==='string'&&uuid.test(v)
  else if(['date','interview','followup','until'].includes(k))valid=validDate(v)
  else if(['updatedAt','recordedAt','voidedAt'].includes(k))valid=validTimestamp(v)||k==='voidedAt'&&validDate(v)
  else if(['time','end'].includes(k))valid=validTime(v)
  else if(k==='year')valid=numberValue(v,1000,9999,true)
  else if(k==='minutes')valid=numberValue(v,0,2147483647,true)
  else if(k==='amount')valid=validAmount(v,r.currency)
  else if(['credits','points','scale'].includes(k))valid=numberValue(v,k==='scale'?0.000001:0,999999999999)
  else if(k==='currency')valid=currencies.has(v)
  else if(k==='timezone'){try{valid=typeof v==='string'&&!!new Intl.DateTimeFormat('en',{timeZone:v})}catch{valid=false}}
  else if(k==='filename')valid=safeName(v)
  else if(enumValues[r.type]?.[k])valid=enumValues[r.type][k].includes(v)
  else valid=textValue(v)
  if(!valid)throw Error('Invalid '+(k==='versions'?'document version':k)+' in imported record.')
 }
 if(r.type==='Application'&&profile&&!r.organization?.trim())throw Error('An application needs an organization.')
 if(r.type==='Event'&&(!validDate(r.date)||!validTime(r.time)||!validTime(r.end)||r.time>=r.end||r.until&&r.until<r.date))throw Error('An event needs a valid date and time range.')
 if(r.type==='Document'&&(!Array.isArray(r.versions)||!r.versions.length))throw Error('The backup contains an invalid document version.')
 if(r.type==='Course'&&!blank(r.points)&&!blank(r.scale)&&Number(r.points)>Number(r.scale))throw Error('Grade points exceed the selected scale.')
 return r
}

export function assertImportReferences(records,existing=[]){
 const all=new Map([...existing,...records].map(r=>[r.id.toLowerCase(),r]))
 for(const r of records){
  for(const [key,types] of Object.entries(referenceTypes)){
   if(blank(r[key]))continue
   const id=r[key].toLowerCase(),target=all.get(id)
   if(!target)throw Error('A referenced record is missing.')
   if(id===r.id.toLowerCase()||!types.includes(target.type))throw Error('Invalid or circular '+key+' reference.')
  }
  for(const value of r.linkedIds||[]){
   const id=value.toLowerCase()
   if(!all.has(id))throw Error('A linked record is missing.')
   if(id===r.id.toLowerCase()||all.get(id).type==='Preferences')throw Error('Invalid self-link or record link.')
  }
 }
}
