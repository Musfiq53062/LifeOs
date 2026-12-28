// Research Mission Control uses private, owner-scoped Note records. No portfolio
// claims are inferred from tags, prose, a manuscript status or an unverified URL.
import {uuid,validDate,safeURL} from './validation.js'

export const RESEARCH_FOLDER='Research Mission Control'
export const RESEARCH_TAG='rmc:v1'
export const RESEARCH_FORMAT='lifeos-research-1'
const obj=v=>v!==null&&typeof v==='object'&&!Array.isArray(v)&&[Object.prototype,null].includes(Object.getPrototypeOf(v))
const text=(label,required=false,maxLength=500)=>({label,type:'text',required,maxLength})
const area=(label,required=false)=>({...text(label,required,12000),type:'textarea'})
const select=(label,options,required=true)=>({label,type:'select',required,options})
const date=(label,required=false)=>({label,type:'date',required})
const url=(label,required=false)=>({label,type:'url',required,maxLength:4096})
const doi=(label='DOI')=>({label,type:'doi',required:false,maxLength:500})
const num=(label,required=false,min=0,max=1e12,integer=false)=>({label,type:'number',required,min,max,integer,step:integer?1:'any'})
const scope=()=>select('Evaluation scope',['Exploratory proxy','Development','Locked test','External replication'])
const schema=(fields,linkTypes,minLinks=0,maxLinks=10)=>({fields,linkTypes,minLinks,maxLinks})
export const researchSchemas=Object.freeze({
 Literature:schema({
  status:select('Reading status',['To read','Reading','Reviewed']),
  authors:text('Authors'),venue:text('Venue'),year:num('Year',false,1000,9999,true),doi:doi(),sourceUrl:url('Source URL'),
  summary:area('Summary'),methodology:area('Methodology'),findings:area('Findings'),
  limitations:area('Limitations'),researchGap:area('Research gap'),relevance:area('Relevance')
 },['Paper','Dataset','Document']),
 'Research task':schema({
  status:select('Status',['To do','In progress','Blocked','Done']),
  priority:select('Priority',['Low','Medium','High']),stage:select('Stage',['Literature review','Proposal','Data','Methodology','Experiments','Evaluation','Manuscript','Submission','Revision']),
  dueDate:date('Due date'),completedOn:date('Completed on'),researchQuestion:area('Research question'),hypothesis:area('Hypothesis'),methodology:area('Methodology'),contribution:area('Expected contribution'),deliverable:area('Deliverable'),blocker:area('Blocker')
 },['Paper','Dataset','Experiment','Task','Document']),
 'Experiment run':schema({
  status:select('Run status',['Planned','Running','Completed','Failed','Cancelled']),
  scope:scope(),startedOn:date('Started on'),endedOn:date('Ended on'),
  configuration:area('Configuration / hyperparameters'),seed:num('Random seed',false,0,4294967295,true),
  codeUrl:url('Code URL'),codeRevision:text('Code revision / commit'),artifactUrl:url('Artifact or notebook URL'),metrics:area('Metrics and evaluation protocol'),logs:area('Execution log'),outcome:area('Run outcome or failure')
 },['Experiment','Dataset','Paper','Document'],1),
 Result:schema({
  status:select('Result status',['Preliminary','Verified','Invalidated']),scope:scope(),
  artifactType:select('Result type',['Metric','Table','Figure'],false),metric:text('Metric'),value:num('Metric value',false,-1e12,1e12),unit:text('Unit'),
  split:text('Evaluation split',true),sampleSize:num('Sample size',false,1,1e12,true),
  measuredOn:date('Measured on',true),artifactUrl:url('Evidence URL'),caption:area('Table or figure caption'),method:area('Measurement method'),limitations:area('Limitations')
 },['Experiment','Document'],1),
 Manuscript:schema({
  status:select('Manuscript status',['Outline','Draft','Under review','Revision','Submitted','Accepted','Published','Rejected']),
  venue:text('Target venue'),version:text('Draft version'),dueDate:date('Next deadline'),
  sourceUrl:url('Manuscript URL'),sections:area('Section progress'),sectionChecklist:area('Section checklist'),latexDraft:{...area('LaTeX draft'),maxLength:50000},nextAction:area('Next action')
 },['Paper','Document'],1),
 Evidence:schema({
  status:select('Confirmed status',['Accepted','Published']),
  sourceType:select('Evidence source',['Owner confirmation','Publication source']),sourceUrl:url('Evidence URL'),
  confirmedOn:date('Confirmed on',true),titleSnapshot:text('Confirmed title',true),
  authorship:text('Authorship'),venue:text('Venue'),doi:doi(),version:text('Dataset version'),
  publicationDate:date('Publication date'),license:text('License'),
  recordCount:num('Record count',false,1,1e12,true),variableCount:num('Variable count',false,1,1e12,true)
 },['Paper','Dataset'],1,1)
})
// Deep freeze public field definitions so an editor cannot accidentally change validation.
for(const s of Object.values(researchSchemas)){
 for(const d of Object.values(s.fields)){if(d.options)Object.freeze(d.options);Object.freeze(d)}
 Object.freeze(s.fields);Object.freeze(s.linkTypes);Object.freeze(s)
}
const nonempty=v=>typeof v==='string'&&v.trim().length>0
const cleanText=(v,max)=>typeof v==='string'&&v.length<=max&&!/[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]/.test(v)
const norm=v=>String(v??'').normalize('NFC').trim().replace(/\s+/g,' ').toLowerCase()
const idKey=v=>typeof v==='string'?v.toLowerCase():''
export function normalizeDOI(v){
 if(typeof v!=='string')return ''
 const raw=v.trim().replace(/^https?:\/\/(?:dx\.)?doi\.org\//i,'').replace(/^doi:\s*/i,'')
 return /^10\.\d{4,9}\/[A-Za-z0-9._;()/:+%-]+$/i.test(raw)&&raw.length<=500?raw.toLowerCase():''
}
const urlKey=v=>{
 if(!safeURL(v))return ''
 const u=new URL(v)
 return u.host+u.pathname.replace(/\/$/,'')+u.search+u.hash
}
const blank=v=>v===undefined||v===null||v===''
function numeric(value,descriptor){
 const valid=typeof value==='number'||typeof value==='string'&&/^-?(?:0|[1-9]\d*)(?:\.\d+)?$/.test(value)
 const n=Number(value)
 return valid&&Number.isFinite(n)&&n>=descriptor.min&&n<=descriptor.max&&(!descriptor.integer||Number.isSafeInteger(n))
}
function cleanFields(kind,fields){
 const definitions=researchSchemas[kind].fields
 if(!obj(fields))throw Error('Research fields must be an object.')
 const clean={}
 for(const key of Object.keys(fields))if(!Object.hasOwn(definitions,key))throw Error('Unsupported research field: '+key)
 for(const [key,d] of Object.entries(definitions)){
  const value=fields[key]
  if(blank(value)){if(d.required)throw Error(d.label+' is required.');continue}
  let valid=false,out=value
  if(d.type==='number'){valid=numeric(value,d);out=Number(value)}
  else if(d.type==='select')valid=typeof value==='string'&&d.options.includes(value)
  else if(d.type==='date')valid=validDate(value)
  else if(d.type==='url')valid=safeURL(value)
  else if(d.type==='doi'){out=normalizeDOI(value);valid=Boolean(out)}
  else {valid=cleanText(value,d.maxLength)&&(!d.required||nonempty(value));if(valid)out=value.trim()}
  if(!valid)throw Error('Invalid '+d.label+'.')
  if(out!=='')clean[key]=out
 }
 if(kind==='Research task'){
  if(clean.status==='Blocked'&&!nonempty(clean.blocker))throw Error('A blocked task needs its blocker.')
  if(clean.status==='Done'&&!clean.completedOn)throw Error('Completed tasks need a completion date.')
  if(clean.status!=='Done'&&clean.completedOn)throw Error('Completion date requires a completed task.')
 }
 if(kind==='Experiment run'){
  const s=clean.status
  if(s==='Planned'&&(clean.startedOn||clean.endedOn))throw Error('A planned run cannot have execution dates.')
  if(s==='Running'&&(!clean.startedOn||clean.endedOn))throw Error('A running experiment needs a start date only.')
  if(['Completed','Failed'].includes(s)&&(!clean.startedOn||!clean.endedOn||!nonempty(clean.outcome)))throw Error('Finished runs need start/end dates and an outcome.')
  if(s==='Cancelled'&&(!clean.endedOn||!nonempty(clean.outcome)))throw Error('Cancelled runs need an end date and reason.')
  if(clean.startedOn&&clean.endedOn&&clean.endedOn<clean.startedOn)throw Error('Run end cannot precede its start.')
 }
 if(kind==='Result'){
  clean.artifactType??='Metric'
  if(clean.artifactType==='Metric'&&(!nonempty(clean.metric)||!Object.hasOwn(clean,'value')))throw Error('Metric results need a metric name and numeric value.')
  if(clean.artifactType!=='Metric'&&(!nonempty(clean.caption)||['metric','value','unit'].some(k=>Object.hasOwn(clean,k))))throw Error('Tables and figures need a caption, not an invented metric.')
 }
 if(kind==='Evidence'){
  if((clean.sourceType==='Publication source'||clean.status==='Published')&&(clean.sourceType!=='Publication source'||!clean.sourceUrl))throw Error('Publication evidence needs a publication source URL.')
  if(clean.publicationDate&&clean.publicationDate>clean.confirmedOn)throw Error('Publication date cannot follow confirmation.')
  const paperLike=nonempty(clean.authorship)&&nonempty(clean.venue)
  const datasetLike=nonempty(clean.version)&&nonempty(clean.license)&&clean.sourceType==='Publication source'&&clean.status==='Published'
  if(paperLike===datasetLike||paperLike&&['version','license','recordCount','variableCount'].some(k=>Object.hasOwn(clean,k))||datasetLike&&(clean.authorship||clean.venue))throw Error('Supply either paper authorship and venue or published dataset version and license.')

 }
 return clean
}

function checkedRecord(input,id,rows){
 if(!obj(input)||!Object.hasOwn(researchSchemas,input.kind)||!nonempty(input.title)||!cleanText(input.title,250)||/[\r\n]/.test(input.title))throw Error('Invalid research kind or title.')
 if(Object.keys(input).some(k=>!['kind','title','fields','linkedIds','projectId'].includes(k)))throw Error('Unsupported research record field.')
 if(id!=null&&(typeof id!=='string'||!uuid.test(id)))throw Error('Invalid research ID.')
 const {kind,title}=input,s=researchSchemas[kind],fields=cleanFields(kind,input.fields)
 const links=input.linkedIds??[]
 if(!Array.isArray(links)||links.length<s.minLinks||links.length>s.maxLinks||links.some(x=>typeof x!=='string'||!uuid.test(x)||idKey(x)===idKey(id))||new Set(links.map(idKey)).size!==links.length)throw Error('Invalid or missing research record links.')
 if(input.projectId&&(typeof input.projectId!=='string'||!uuid.test(input.projectId)))throw Error('Invalid research project.')
 const model={kind,title:title.trim(),fields,linkedIds:links.slice(),projectId:input.projectId||'',id}
 if(rows!==undefined){
  if(!Array.isArray(rows))throw Error('Research validation requires workspace rows.')
  const byId=new Map()
  for(const r of rows){
   if(!r?.id)continue
   const key=idKey(r.id)
   if(byId.has(key))byId.set(key,null)
   else byId.set(key,r)
  }
  const targets=links.map(x=>byId.get(idKey(x)))
  if(targets.some(x=>!x||!s.linkTypes.includes(x.type)))throw Error('A research link is missing, ambiguous or has the wrong record type.')
  if(model.projectId&&byId.get(idKey(model.projectId))?.type!=='Project')throw Error('The research project is missing.')
  if(['Experiment run','Result'].includes(kind)&&targets.filter(x=>x.type==='Experiment').length!==1)throw Error('Link exactly one experiment.')
  if(kind==='Manuscript'&&!targets.some(x=>x.type==='Paper'))throw Error('Link at least one paper.')
  if(kind==='Result'&&(fields.status==='Verified'||fields.artifactType!=='Metric')&&!fields.artifactUrl&&!targets.some(x=>x.type==='Document'))throw Error('Link an evidence document or supply an artifact URL for verified metrics, tables and figures.')
  if(kind==='Evidence')assertEvidence(fields,targets[0])
 }
 return model
}
function assertEvidence(f,target){
 if(norm(f.titleSnapshot)!==norm(target.title))throw Error('Evidence title no longer matches its source record.')
 if(target.type==='Paper'){
  if(!['Accepted','Published'].includes(target.status)||f.status!==target.status)throw Error('Evidence status does not match the current paper.')
  if(!nonempty(f.authorship)||!nonempty(f.venue)||norm(f.venue)!==norm(target.venue))throw Error('Paper authorship and matching venue are required.')
  if(norm(target.doi)&&(!normalizeDOI(target.doi)||f.doi!==normalizeDOI(target.doi)))throw Error('Evidence DOI does not match the paper DOI.')
  if(f.doi&&!norm(target.doi))throw Error('Add the DOI to the source paper first.')
  if(f.status==='Published'&&(!urlKey(target.url)||urlKey(target.url)!==urlKey(f.sourceUrl))&&(!normalizeDOI(target.doi)||normalizeDOI(target.doi)!==normalizeDOI(f.sourceUrl)))throw Error('Published paper evidence must match the paper URL or DOI.')
  if(['version','license','recordCount','variableCount'].some(k=>Object.hasOwn(f,k)))throw Error('Dataset details do not belong on paper evidence.')
 }else if(target.type==='Dataset'){
  if(f.status!=='Published'||f.sourceType!=='Publication source'||!urlKey(target.url)||urlKey(target.url)!==urlKey(f.sourceUrl))throw Error('Published dataset evidence needs its matching public publication source.')
  if(!nonempty(f.version)||norm(f.version)!==norm(target.version)||!nonempty(f.license)||norm(f.license)!==norm(target.license))throw Error('Dataset version and license must match the source record.')
  if(f.authorship||f.venue)throw Error('Paper authorship and venue do not belong on dataset evidence.')
 }else throw Error('Evidence must link a paper or dataset.')
}
export function makeResearchNote(input,id,rows){
 const model=checkedRecord(input,id,rows)
 const notes=JSON.stringify({format:RESEARCH_FORMAT,kind:model.kind,fields:model.fields})
 if(notes.length>100000)throw Error('Research notes must fit within the workspace text limit.')
 const note={type:'Note',title:model.title,folder:RESEARCH_FOLDER,tags:RESEARCH_TAG,notes,linkedIds:model.linkedIds}
 if(id)note.id=id
 if(model.projectId)note.projectId=model.projectId
 return note
}
export function isResearchNote(row){return row?.type==='Note'&&(row.folder===RESEARCH_FOLDER||row.tags===RESEARCH_TAG)}
export function parseResearchNote(row,rows){
 try{
  if(!isResearchNote(row)||row.folder!==RESEARCH_FOLDER||row.tags!==RESEARCH_TAG||typeof row.notes!=='string'||row.notes.length>100000||!row.id||!uuid.test(row.id))return null
  const data=JSON.parse(row.notes)
  if(!obj(data)||data.format!==RESEARCH_FORMAT||Object.keys(data).some(k=>!['format','kind','fields'].includes(k)))return null
  return checkedRecord({kind:data.kind,title:row.title,fields:data.fields,linkedIds:row.linkedIds??[],projectId:row.projectId||''},row.id,rows)
 }catch{return null}
}

// Evidence rows are user-maintained assertions, not independently authenticated
// bibliographic verification. Conflicting or stale assertions never increase counts.
export function portfolioSummary(rows){
 const papers=[],datasets=[],excluded=[],conflicts=[]
 const targets=new Map(),duplicateIds=new Set()
 for(const r of rows){
  const key=idKey(r?.id)
  if(!key)continue
  if(targets.has(key))duplicateIds.add(key)
  else targets.set(key,r)
 }
 const grouped=new Map()
 for(const row of rows){
  if(!isResearchNote(row))continue
  let declaredEvidence=false
  try{declaredEvidence=JSON.parse(row.notes)?.kind==='Evidence'}catch{}
  if(!declaredEvidence)continue
  const model=parseResearchNote(row,rows)
  const key=Array.isArray(row.linkedIds)&&row.linkedIds.length===1?idKey(row.linkedIds[0]):''
  if(!model||duplicateIds.has(idKey(row.id))||duplicateIds.has(key)){
   excluded.push({id:row.id,reason:'Invalid, conflicting or stale evidence.'})
   if(key){const group=grouped.get(key)||{valid:[],invalid:0};group.invalid++;grouped.set(key,group)}
   continue
  }
  const group=grouped.get(key)||{valid:[],invalid:0}
  group.valid.push(model);grouped.set(key,group)
 }
 const candidates=[]
 const claimKeys=['status','titleSnapshot','authorship','venue','doi','version','license','publicationDate','recordCount','variableCount']
 for(const [key,group] of grouped){
  if(!group.valid.length)continue
  const disagreements=claimKeys.some(k=>new Set(group.valid.map(e=>e.fields[k]).filter(v=>!blank(v)).map(norm)).size>1)
  if(group.invalid||disagreements){conflicts.push({id:key,reason:'Evidence assertions disagree or no longer match.'});continue}
  const evidence=group.valid.slice().sort((a,b)=>b.fields.confirmedOn.localeCompare(a.fields.confirmedOn))[0]
  candidates.push({record:targets.get(key),evidence})
 }
 // Separate source records that point to the same title or bibliographic identifier
 // are unresolved duplicates, not two separate contributions.
 for(const candidate of candidates){
  const {record,evidence}=candidate
  const duplicates=candidates.filter(other=>other!==candidate&&other.record.type===record.type&&(
   norm(other.record.title)===norm(record.title)||
   normalizeDOI(evidence.fields.doi)&&normalizeDOI(evidence.fields.doi)===normalizeDOI(other.evidence.fields.doi)||
   record.type==='Dataset'&&urlKey(record.url)&&urlKey(record.url)===urlKey(other.record.url)
  ))
  if(duplicates.length){conflicts.push({id:record.id,reason:'Duplicate paper or dataset identity.'});continue}
  ;(record.type==='Paper'?papers:datasets).push(candidate)
 }
 const acceptedCount=papers.filter(x=>x.evidence.fields.status==='Accepted').length
 const publishedPaperCount=papers.filter(x=>x.evidence.fields.status==='Published').length
 return {papers,datasets,paperCount:papers.length,acceptedCount,publishedPaperCount,datasetCount:datasets.length,excluded,conflicts}
}
