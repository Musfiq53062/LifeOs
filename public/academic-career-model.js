// Academic & Career OS: private structured Note records backed by the existing
// Course, Assessment, Application and ProfileItem records. No claims are inferred.
import {uuid,validDate,safeURL} from './validation.js'
import {academicSummary} from './study.js'
import {portfolioSummary} from './research-model.js'

export const ACADEMIC_CAREER_FOLDER='Academic & Career OS'
export const ACADEMIC_CAREER_TAG='aco:v1'
export const ACADEMIC_CAREER_FORMAT='lifeos-academic-career-1'
const own=(v,k)=>Object.hasOwn(v,k)
const plain=v=>v!==null&&typeof v==='object'&&!Array.isArray(v)&&[Object.prototype,null].includes(Object.getPrototypeOf(v))
const norm=v=>String(v??'').normalize('NFC').trim().replace(/\s+/g,' ').toLowerCase()
const key=v=>typeof v==='string'?v.toLowerCase():''
const empty=v=>v==null||v===''
const text=(label,required=false,maxLength=500)=>({label,type:'text',required,maxLength})
const area=(label,required=false)=>({...text(label,required,12000),type:'textarea'})
const choice=(label,options,required=true)=>({label,type:'select',options,required})
const date=(label,required=false)=>({label,type:'date',required})
const url=(label,required=false)=>({label,type:'url',required,maxLength:4096})
const number=(label,required=false,min=0,max=100000,integer=false)=>({label,type:'number',required,min,max,integer,step:integer?1:'any'})
const verification=()=>({verification:choice('Evidence status',['Unverified','Owner confirmed','Source confirmed']),confirmedOn:date('Confirmation date'),sourceUrl:url('Source URL')})
const proofTypes=['Course','Assessment','Project','ProfileItem','Paper','Dataset','Document','Experiment']
const schema=(fields,linkTypes,minLinks=0,maxLinks=10)=>({fields,linkTypes,minLinks,maxLinks})
export const academicCareerSchemas=Object.freeze({
 'Degree audit':schema({
  institution:text('Institution',true),program:text('Degree or program',true),
  requiredCredits:number('Required credits',true,1),earnedCredits:number('Confirmed earned credits'),
  asOf:date('Audit date',true),status:choice('Degree status',['In progress','Coursework complete','Requirements complete','Graduated']),
  outstanding:area('Remaining requirements'),...verification()
 },['Course','Document']),
 Transcript:schema({
  institution:text('Institution',true),program:text('Degree or program',true),asOf:date('Transcript date',true),
  cgpa:number('Transcript CGPA',true,0,100),scale:number('Grading scale',true,0.01,100),
  gradedCredits:number('Transcript graded credits'),...verification()
 },['Course','Document']),
 'Academic milestone':schema({
  category:choice('Milestone',['Thesis','Internship','Coursework','Graduation','Other']),
  status:choice('Status',['Planned','In progress','Blocked','Completed']),dueDate:date('Due date'),
  completedOn:date('Completion date'),deliverable:area('Deliverable'),blocker:area('Blocker'),...verification()
 },['Course','Task','Document','Project','Paper','Experiment']),
 'Study plan':schema({
  status:choice('Status',['Planned','In progress','Completed','Skipped']),topic:text('Topic',true),
  priority:choice('Priority',['Low','Medium','High']),studyDate:date('Study date',true),
  plannedMinutes:number('Planned minutes',true,1,1440,true),actualMinutes:number('Actual minutes',false,0,1440,true),
  completedOn:date('Completion date'),method:area('Study method'),outcome:area('Learning outcome')
 },['Course','Assessment','Task'],1),
 'Internship circular':schema({
  titleSnapshot:text('Role title',true),organizationSnapshot:text('Organization',true),
  deadline:date('Circular deadline'),description:area('Job description',true),requiredSkills:area('Required qualifications'),
  preferredSkills:area('Preferred qualifications'),eligibility:area('Eligibility'),location:text('Location'),
  workMode:text('Work mode'),duration:text('Duration'),checkedOn:date('Last checked',true),...verification()
 },['Application','Document'],1,2),
 'JD criterion':schema({
  criterion:text('Requirement',true),category:choice('Requirement type',['Required','Nice to have']),circularCheckedOn:date('Circular check date'),
  match:choice('Fit assessment',['Unknown','Missing','Supported']),proofTitle:text('Evidence record title'),
  rationale:area('Fit rationale'),...verification()
 },['Application',...proofTypes],1,2),
 'CV draft':schema({
  displayName:text('Display name',true),headline:text('Target headline',true),contactLine:text('Reviewed public contact line'),
  version:text('Draft version',true),status:choice('Draft status',['Draft','Reviewed']),summary:area('Private editorial notes'),
  ...verification()
 },['ProfileItem','Application'],1,2),
 'CV claim':schema({
  section:choice('CV section',['Profile','Education','Skills','Experience','Projects','Research','Awards','Certifications','Other']),
  claim:area('Exact reviewed CV statement',true),proofTitle:text('Evidence record title',true),...verification()
 },proofTypes,2,2),
 'Interview & follow-up':schema({
  stage:choice('Activity',['Interview','Follow-up','Offer review','Decision']),
  status:choice('Status',['Planned','Scheduled','Completed','Cancelled']),scheduledOn:date('Scheduled date',true),
  completedOn:date('Completion date'),preparation:area('Preparation'),outcome:area('Outcome'),nextAction:area('Next action'),
  ...verification()
 },['Application','Document','Task','Event'],1,4)
})
for(const s of Object.values(academicCareerSchemas)){for(const d of Object.values(s.fields)){if(d.options)Object.freeze(d.options);Object.freeze(d)}Object.freeze(s.fields);Object.freeze(s.linkTypes);Object.freeze(s)}
const validText=(v,max)=>typeof v==='string'&&v.trim()&&v.length<=max&&!/[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]/.test(v)
const numeric=(v,d)=>(typeof v==='number'||typeof v==='string'&&/^(?:0|[1-9]\d*)(?:\.\d+)?$/.test(v))&&Number.isFinite(Number(v))&&Number(v)>=d.min&&Number(v)<=d.max&&(!d.integer||Number.isSafeInteger(Number(v)))
const sourceKey=v=>{if(!safeURL(v))return '';const u=new URL(v);return u.host+u.pathname.replace(/\/$/,'')+u.search+u.hash}
function fieldsFor(kind,raw){
 const defs=academicCareerSchemas[kind].fields
 if(!plain(raw))throw Error('Academic and career fields must be an object.')
 for(const k of Object.keys(raw))if(!own(defs,k))throw Error('Unsupported academic/career field: '+k)
 const fields={}
 for(const [k,d] of Object.entries(defs)){
  const v=raw[k]
  if(empty(v)){if(d.required)throw Error(d.label+' is required.');continue}
  let ok=false,value=v
  if(d.type==='number'){ok=numeric(v,d);value=Number(v)}
  else if(d.type==='select')ok=d.options.includes(v)
  else if(d.type==='date')ok=validDate(v)
  else if(d.type==='url')ok=safeURL(v)
  else {ok=validText(v,d.maxLength);if(ok)value=v.trim()}
  if(!ok)throw Error('Invalid '+d.label+'.')
  fields[k]=value
 }
 if(fields.verification&&fields.verification!=='Unverified'&&!fields.confirmedOn)throw Error('Confirmed information needs a confirmation date.')
 if(fields.verification==='Unverified'&&fields.confirmedOn)throw Error('Unverified information cannot have a confirmation date.')
 if(fields.asOf&&fields.confirmedOn&&fields.asOf>fields.confirmedOn)throw Error('Confirmation cannot precede the record date.')
 if(kind==='Transcript'&&fields.cgpa>fields.scale)throw Error('Transcript CGPA exceeds its scale.')
 if(kind==='Academic milestone'&&fields.status==='Blocked'&&!fields.blocker)throw Error('Describe the blocker.')
 if(['Academic milestone','Study plan','Interview & follow-up'].includes(kind)){
  if(fields.status==='Completed'&&!fields.completedOn)throw Error('Completed activities need a completion date.')
  if(fields.status!=='Completed'&&fields.completedOn)throw Error('Completion date requires Completed status.')
 }
 if(kind==='Study plan'&&fields.completedOn&&fields.completedOn<fields.studyDate)throw Error('Completion cannot precede the study date.')
 if(kind==='Interview & follow-up'&&fields.completedOn&&fields.completedOn<fields.scheduledOn)throw Error('Completion cannot precede the scheduled date.')
 if(kind==='Internship circular'&&fields.confirmedOn&&fields.checkedOn>fields.confirmedOn)throw Error('Confirmation cannot precede the circular check.')
 if(kind==='JD criterion'&&fields.match==='Supported'&&(fields.verification==='Unverified'||!fields.proofTitle||!fields.rationale||!fields.circularCheckedOn))throw Error('Supported requirements need explicitly confirmed evidence and rationale.')
 if(kind==='CV draft'&&fields.status==='Reviewed'&&fields.verification==='Unverified')throw Error('Reviewed CV headers require owner or source confirmation.')
 return fields
}
function checked(input,id,rows){
 if(!plain(input)||!own(academicCareerSchemas,input.kind)||!validText(input.title,250)||/[\r\n]/.test(input.title))throw Error('Invalid academic/career kind or title.')
 if(Object.keys(input).some(k=>!['kind','title','fields','linkedIds','projectId'].includes(k)))throw Error('Unsupported academic/career record field.')
 if(id!=null&&(typeof id!=='string'||!uuid.test(id)))throw Error('Invalid record ID.')
 const {kind}=input,s=academicCareerSchemas[kind],fields=fieldsFor(kind,input.fields),links=input.linkedIds??[]
 if(!Array.isArray(links)||links.length<s.minLinks||links.length>s.maxLinks||links.some(x=>typeof x!=='string'||!uuid.test(x)||key(x)===key(id))||new Set(links.map(key)).size!==links.length)throw Error('Invalid linked record IDs.')
 if(input.projectId&&(typeof input.projectId!=='string'||!uuid.test(input.projectId)))throw Error('Invalid project link.')
 const model={kind,title:input.title.trim(),fields,linkedIds:links.slice(),projectId:input.projectId||'',id}
 if(rows!==undefined){
  if(!Array.isArray(rows))throw Error('Workspace rows required.')
  const lookup=new Map()
  for(const r of rows){if(!r?.id)continue;const k=key(r.id);lookup.set(k,lookup.has(k)?null:r)}
  if(id&&lookup.has(key(id))&&lookup.get(key(id))===null)throw Error('Ambiguous structured record ID.')
  const targets=links.map(x=>lookup.get(key(x)))
  if(targets.some(r=>!r||!s.linkTypes.includes(r.type)))throw Error('Missing, ambiguous or wrong-type linked record.')
  if(model.projectId&&lookup.get(key(model.projectId))?.type!=='Project')throw Error('Project link is missing.')
  if(fields.verification==='Source confirmed'&&!fields.sourceUrl&&!targets.some(r=>r.type==='Document'))throw Error('Source confirmation needs a source URL or linked evidence document.')
  const apps=targets.filter(r=>r.type==='Application'),cv=targets.filter(r=>r.type==='ProfileItem'&&r.kind==='CV version')
  if(['Internship circular','JD criterion','Interview & follow-up'].includes(kind)&&apps.length!==1)throw Error('Link exactly one internship application.')
  if(kind==='Internship circular'){
   const a=apps[0]
   if(norm(fields.titleSnapshot)!==norm(a.title)||norm(fields.organizationSnapshot)!==norm(a.organization)||(fields.deadline||'')!==(a.date||''))throw Error('Circular snapshot no longer matches its application.')
   if(fields.verification==='Source confirmed'&&fields.sourceUrl&&sourceKey(fields.sourceUrl)!==sourceKey(a.url))throw Error('Circular source must match the saved application URL.')
  }
  if(kind==='Study plan'&&!targets.some(r=>['Course','Assessment'].includes(r.type)))throw Error('Link a course or assessment to the study plan.')
  if(kind==='CV draft'){
   if(cv.length!==1||targets.some(r=>r.type==='ProfileItem'&&r.kind!=='CV version')||apps.length>1)throw Error('Link one CV version and optionally one target application.')
   if(cv[0].version&&norm(fields.version)!==norm(cv[0].version))throw Error('CV version must match the linked version record.')
  }
  if(kind==='CV claim'||kind==='JD criterion'&&fields.match==='Supported'){
   if(kind==='CV claim'&&cv.length!==1)throw Error('Link exactly one CV version.')
   const proof=targets.filter(r=>kind==='CV claim'?r.id!==cv[0].id:r.type!=='Application')
   if(proof.length!==1||!proofTypes.includes(proof[0].type)||norm(proof[0].title)!==norm(fields.proofTitle))throw Error('Link exactly one matching evidence record.')
   if(fields.verification==='Source confirmed'&&proof[0].type!=='Document'){
    const evidenceURLs=[proof[0].url,proof[0].repository,proof[0].demo,proof[0].doi&&'https://doi.org/'+proof[0].doi].filter(safeURL)
    if(!fields.sourceUrl||!evidenceURLs.some(v=>sourceKey(v)===sourceKey(fields.sourceUrl)))throw Error('Evidence URL must match its linked source record; alternatively link a source document or use owner confirmation.')
   }
   if(fields.verification!=='Unverified'&&['Paper','Dataset'].includes(proof[0].type)){
    const portfolio=portfolioSummary(rows)
    if(![...portfolio.papers,...portfolio.datasets].some(p=>key(p.record.id)===key(proof[0].id)))throw Error('Research evidence must be confirmed in Research Mission Control.')
   }
  }
 }
 return model
}
export function isAcademicCareerNote(row){return row?.type==='Note'&&(row.folder===ACADEMIC_CAREER_FOLDER||row.tags===ACADEMIC_CAREER_TAG)}
export function makeAcademicCareerNote(input,id,rows){
 const m=checked(input,id,rows),notes=JSON.stringify({format:ACADEMIC_CAREER_FORMAT,kind:m.kind,fields:m.fields})
 if(notes.length>100000)throw Error('Academic/career note exceeds the workspace text limit.')
 return {type:'Note',title:m.title,folder:ACADEMIC_CAREER_FOLDER,tags:ACADEMIC_CAREER_TAG,notes,linkedIds:m.linkedIds,...(id?{id}:{}),...(m.projectId?{projectId:m.projectId}:{})}
}
export function parseAcademicCareerNote(row,rows){
 try{
  if(!isAcademicCareerNote(row)||row.folder!==ACADEMIC_CAREER_FOLDER||row.tags!==ACADEMIC_CAREER_TAG||!row.id||!uuid.test(row.id)||typeof row.notes!=='string'||row.notes.length>100000)return null
  const n=JSON.parse(row.notes)
  if(!plain(n)||n.format!==ACADEMIC_CAREER_FORMAT||Object.keys(n).some(k=>!['format','kind','fields'].includes(k)))return null
  return checked({kind:n.kind,title:row.title,fields:n.fields,linkedIds:row.linkedIds??[],projectId:row.projectId||''},row.id,rows)
 }catch{return null}
}
const confirmed=m=>m?.fields.verification&&m.fields.verification!=='Unverified'
const claimProof=(m,rows)=>rows.find(r=>m.linkedIds.includes(r.id)&&!(r.type==='ProfileItem'&&r.kind==='CV version'))
function uniqueConfirmed(models,identity,claim){
 const groups=new Map()
 for(const m of models.filter(confirmed)){const k=identity(m),list=groups.get(k)||[];list.push(m);groups.set(k,list)}
 const selected=[],conflicts=[]
 for(const [k,list] of groups){
  if(new Set(list.map(claim)).size!==1)conflicts.push(k)
  else selected.push(list[0])
 }
 return {selected,conflicts}
}
export function academicCareerSummary(rows,today=''){
 const valid=[],stale=[]
 for(const row of rows.filter(isAcademicCareerNote)){const m=parseAcademicCareerNote(row,rows);if(m)valid.push(m);else stale.push(row.id)}
 const models=kind=>valid.filter(m=>m.kind===kind)
 const courses=rows.filter(r=>r.type==='Course'&&Number.isFinite(Number(r.credits))&&Number(r.credits)>=0&&Number(r.scale)>0&&(empty(r.points)||Number.isFinite(Number(r.points))&&Number(r.points)>=0&&Number(r.points)<=Number(r.scale)))
 const ledger=academicSummary(courses)
 const transcripts=uniqueConfirmed(models('Transcript'),m=>[norm(m.fields.institution),norm(m.fields.program),m.fields.asOf].join('|'),m=>JSON.stringify([m.fields.cgpa,m.fields.scale,m.fields.gradedCredits??null]))
 const latestTranscripts=transcripts.selected.filter(m=>![...transcripts.selected,...models('Transcript').filter(t=>transcripts.conflicts.includes([norm(t.fields.institution),norm(t.fields.program),t.fields.asOf].join('|')))].some(t=>norm(t.fields.institution)===norm(m.fields.institution)&&norm(t.fields.program)===norm(m.fields.program)&&t.fields.asOf>m.fields.asOf))
 const audits=uniqueConfirmed(models('Degree audit'),m=>[norm(m.fields.institution),norm(m.fields.program),m.fields.asOf].join('|'),m=>JSON.stringify([m.fields.requiredCredits,m.fields.earnedCredits??null,m.fields.status,norm(m.fields.outstanding)]))
 const latestAudits=audits.selected.filter(m=>![...audits.selected,...models('Degree audit').filter(t=>audits.conflicts.includes([norm(t.fields.institution),norm(t.fields.program),t.fields.asOf].join('|')))].some(t=>norm(t.fields.institution)===norm(m.fields.institution)&&norm(t.fields.program)===norm(m.fields.program)&&t.fields.asOf>m.fields.asOf))
 const applications=rows.filter(r=>r.type==='Application').map(record=>{
  const linked=m=>m.linkedIds.some(x=>key(x)===key(record.id))
  const circulars=models('Internship circular').filter(linked).filter(confirmed).sort((a,b)=>b.fields.checkedOn.localeCompare(a.fields.checkedOn))
  const current=circulars.filter(m=>m.fields.checkedOn===circulars[0]?.fields.checkedOn)
  const circular=current.length&&new Set(current.map(m=>JSON.stringify([norm(m.fields.description),norm(m.fields.requiredSkills),norm(m.fields.preferredSkills),norm(m.fields.eligibility)]))).size===1?current[0]:null
  const criteria=models('JD criterion').filter(linked)
  const groups=new Map()
  for(const c of criteria){const k=norm(c.fields.criterion),list=groups.get(k)||[];list.push(c);groups.set(k,list)}
  const fit={required:{supported:0,missing:0,unknown:0,total:0},preferred:{supported:0,missing:0,unknown:0,total:0}}
  for(const list of groups.values()){
   const c=list[0],bucket=c.fields.category==='Required'?fit.required:fit.preferred
   const consistent=new Set(list.map(m=>[m.fields.category,m.fields.match,m.fields.proofTitle||''].join('|'))).size===1
   const status=!circular||!consistent||!confirmed(c)||c.fields.circularCheckedOn!==circular.fields.checkedOn?'Unknown':c.fields.match
   bucket[status.toLowerCase()]++;bucket.total++
  }
  return {record,circular,fit,activities:models('Interview & follow-up').filter(linked)}
 })
 return {ledger,transcripts:latestTranscripts,transcriptConflicts:transcripts.conflicts,audits:latestAudits,auditConflicts:audits.conflicts,applications,models:valid,stale,
  upcoming:models('Study plan').filter(m=>!['Completed','Skipped'].includes(m.fields.status)&&(!today||m.fields.studyDate>=today)),
  milestones:models('Academic milestone')}
}
export function traceableCV(draftId,rows){
 const draftRow=rows.find(r=>key(r?.id)===key(draftId))
 const draft=parseAcademicCareerNote(draftRow,rows)
 if(!draft||draft.kind!=='CV draft'||draft.fields.status!=='Reviewed'||!confirmed(draft))throw Error('Review and confirm the CV draft first.')
 const cvId=draft.linkedIds.find(x=>rows.some(r=>key(r.id)===key(x)&&r.type==='ProfileItem'&&r.kind==='CV version'))
 const claims=rows.filter(isAcademicCareerNote).map(r=>parseAcademicCareerNote(r,rows)).filter(m=>m?.kind==='CV claim'&&m.linkedIds.some(x=>key(x)===key(cvId))&&confirmed(m))
 const groups=new Map()
 for(const m of claims){const k=norm(m.fields.claim),list=groups.get(k)||[];list.push(m);groups.set(k,list)}
 const valid=[...groups.values()].filter(list=>new Set(list.map(m=>m.fields.section+'|'+norm(m.fields.proofTitle))).size===1).map(list=>list[0])
 if(!valid.length)throw Error('Add at least one confirmed, linked CV claim.')
 const sections=academicCareerSchemas['CV claim'].fields.section.options
 const lines=[draft.fields.displayName,draft.fields.headline,...(draft.fields.contactLine?[draft.fields.contactLine]:[])]
 for(const section of sections){const selected=valid.filter(m=>m.fields.section===section);if(selected.length)lines.push('',section.toUpperCase(),...selected.map(m=>m.fields.claim))}
 return {text:lines.join('\n'),claims:valid.map(m=>({statement:m.fields.claim,section:m.fields.section,verification:m.fields.verification,proof:claimProof(m,rows)?.title||m.fields.proofTitle})),draft}
}
const latexEscape=s=>String(s).replace(/[\\{}%$&#_^~]/g,c=>({'\\':'\\textbackslash{}','^':'\\textasciicircum{}','~':'\\textasciitilde{}'}[c]||'\\'+c))
export function cvLatex(text){
 const lines=String(text).split('\n')
 return '\\documentclass[11pt,a4paper]{article}\n\\usepackage[margin=0.7in]{geometry}\n\\usepackage[utf8]{inputenc}\n\\usepackage[T1]{fontenc}\n\\setlength{\\parindent}{0pt}\n\\begin{document}\n'+lines.map((l,i)=>i===0?'\\section*{'+latexEscape(l)+'}':/^[A-Z ]{3,}$/.test(l)?'\\subsection*{'+latexEscape(l)+'}':l?latexEscape(l)+'\\par':'').join('\n')+'\n\\end{document}\n'
}
