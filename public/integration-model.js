// Read-only imported snapshots; no provider tokens, fetches, or external mutations.
import {validDate,validTime,validTimestamp,safeURL,uuid} from './validation.js'
export const INTEGRATION_FOLDER='Read-only integrations'
export const INTEGRATION_TAG='integration:v1'
const FORMAT='lifeos-integration-1'
const DAY=86400000, MAX_BYTES=262144, MAX_EVENTS=500, MAX_OCCURRENCES=200, MAX_DAYS=93
const clean=(value,max=500)=>typeof value==='string'&&value.length>0&&value.length<=max&&!/[\x00-\x1f\x7f]/.test(value)
const object=v=>v!==null&&typeof v==='object'&&!Array.isArray(v)&&[Object.prototype,null].includes(Object.getPrototypeOf(v))
const dateMs=d=>Date.parse(d+'T00:00:00Z')
const dateStr=ms=>new Date(ms).toISOString().slice(0,10)
const addDays=(d,n)=>dateStr(dateMs(d)+n*DAY)
const foldKey=s=>s.normalize('NFC').trim().replace(/\s+/g,' ').toLowerCase()
const exactKeys=(v,keys)=>object(v)&&Object.keys(v).every(k=>keys.includes(k))
const zoneValid=z=>typeof z==='string'&&z.length<=100&&(()=>{try{new Intl.DateTimeFormat('en',{timeZone:z});return true}catch{return false}})()
const isoUTC=v=>validTimestamp(v)&&v.endsWith('Z')
const boundedText=(v,max)=>clean(v,max)||v===''
const sameDateRange=(a,b)=>validDate(a)&&validDate(b)&&a<=b&&(dateMs(b)-dateMs(a))/DAY<MAX_DAYS

// Convert a local wall time to an instant, rejecting ambiguous/nonexistent DST
// times rather than silently inventing an offset. UTC events need no conversion.
const zoneFormatters=new Map()
function partsFor(epoch,zone){
 let fmt=zoneFormatters.get(zone)
 if(!fmt){
  fmt=new Intl.DateTimeFormat('en-GB',{timeZone:zone,year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',second:'2-digit',hourCycle:'h23'})
  zoneFormatters.set(zone,fmt)
 }
 const parts=Object.fromEntries(fmt.formatToParts(new Date(epoch)).filter(p=>p.type!=='literal').map(p=>[p.type,p.value]))
 const date=parts.year.padStart(4,'0')+'-'+parts.month+'-'+parts.day
 return {date,time:parts.hour+':'+parts.minute+':'+parts.second}
}
export function zonedInstant(date,time,zone){
 if(!validDate(date)||!/^\d\d:\d\d:\d\d$/.test(time)||!validTime(time.slice(0,5))||Number(time.slice(-2))>59||!zoneValid(zone))throw Error('Invalid calendar time or timezone.')
 const desired=Date.parse(date+'T'+time+'Z')
 if(zone==='UTC')return desired
 const offsets=new Set()
 for(const delta of [-DAY,0,DAY]){
  const reference=desired+delta,parts=partsFor(reference,zone)
  offsets.add(Date.parse(parts.date+'T'+parts.time+'Z')-reference)
 }
 const matches=[...offsets].map(offset=>desired-offset).filter(epoch=>{
  const parts=partsFor(epoch,zone);return parts.date===date&&parts.time===time
 })
 if(matches.length!==1)throw Error('Ambiguous or nonexistent wall time at a timezone transition.')
 return matches[0]
}
export function calendarDisplay(occurrence,zone){
 if(!zoneValid(zone))throw Error('Invalid calendar timezone.')
 if(occurrence.allDay)return {start:occurrence.start,end:occurrence.end,when:occurrence.start+' · all day'+(addDays(occurrence.start,1)===occurrence.end?'':' through '+addDays(occurrence.end,-1))}
 const a=partsFor(Date.parse(occurrence.start),zone),b=partsFor(Date.parse(occurrence.end),zone)
 return {start:a.date,startTime:a.time.slice(0,5),end:b.date,endTime:b.time.slice(0,5),when:a.date+' '+a.time.slice(0,5)+' – '+(b.date!==a.date?b.date+' ':'')+b.time.slice(0,5)+' ('+zone+')'}
}
function temporal(value,params,zone){
 const declared=params.VALUE?.toUpperCase()
 const dateOnly=/^(\d{4})(\d{2})(\d{2})$/.exec(value)
 if(dateOnly&&(declared==='DATE'||!declared)&&!params.TZID){
  const date=dateOnly.slice(1).join('-')
  if(!validDate(date))throw Error('Invalid date.')
  return {date,allDay:true}
 }
 const m=/^(\d{4})(\d{2})(\d{2})T(\d{2})(\d{2})(\d{2})(Z?)$/.exec(value)
 if(!m||declared&&declared!=='DATE-TIME'||m[7]&&params.TZID)throw Error('Unsupported or invalid calendar date/time.')
 const date=m.slice(1,4).join('-'),time=m.slice(4,7).join(':'),eventZone=m[7]?'UTC':params.TZID||zone
 const epoch=zonedInstant(date,time,eventZone)
 return {date,time,zone:eventZone,epoch,allDay:false}
}
function parseLine(line){
 let colon=-1,quoted=false
 for(let i=0;i<line.length;i++){if(line[i]==='"')quoted=!quoted;else if(line[i]===':'&&!quoted){colon=i;break}}
 if(colon<1)throw Error('Invalid iCalendar content line.')
 const parts=line.slice(0,colon).match(/(?:[^;"]|"[^"]*")+/g)
 if(!parts?.length)throw Error('Invalid iCalendar property.')
 const name=parts.shift().toUpperCase(),params={}
 if(!/^[A-Z0-9-]+$/.test(name))throw Error('Invalid iCalendar property.')
 for(const part of parts){
  const eq=part.indexOf('='),key=part.slice(0,eq).toUpperCase()
  if(eq<1||! /^[A-Z0-9-]+$/.test(key)||Object.hasOwn(params,key))throw Error('Invalid iCalendar parameter.')
  const val=part.slice(eq+1)
  params[key]=val.startsWith('"')&&val.endsWith('"')?val.slice(1,-1):val
 }
 return {name,params,value:line.slice(colon+1)}
}
const decodedText=v=>v.replace(/\\([nN,;\\])/g,(_,c)=>/[nN]/.test(c)?' ':c).replace(/[\r\n\t]/g,' ').trim()
const single=(props,name,required=false)=>{
 const matches=props.filter(p=>p.name===name)
 if(matches.length>1||required&&matches.length!==1)throw Error('Missing or duplicate '+name+'.')
 return matches[0]
}
function eventGroups(text){
 if(typeof text!=='string'||new TextEncoder().encode(text).length>MAX_BYTES||text.includes('\0'))throw Error('Use an iCalendar file up to 256 KiB.')
 const lines=text.replace(/^\uFEFF/,'').replace(/\r\n|\r/g,'\n').replace(/\n[ \t]/g,'').split('\n').filter(line=>line.length>0)
 if(lines.length>20000||lines[0]?.toUpperCase()!=='BEGIN:VCALENDAR'||lines.at(-1)?.toUpperCase()!=='END:VCALENDAR')throw Error('Expected one VCALENDAR container.')
 const stack=[],groups=[];let current=null,rootCount=0
 for(const line of lines){
  if(line.length>12000)throw Error('iCalendar line too long.')
  const p=parseLine(line)
  if(p.name==='BEGIN'){
    const component=p.value.toUpperCase()
    if(!/^[A-Z0-9-]+$/.test(component)||stack.length>8)throw Error('Invalid iCalendar nesting.')
    if(component==='VCALENDAR'&&(stack.length||++rootCount!==1))throw Error('Expected one VCALENDAR.')
    if(component==='VEVENT'){
      if(stack.length!==1||stack[0]!=='VCALENDAR')throw Error('Invalid VEVENT nesting.')
      current=[]
    }
    stack.push(component)
  }else if(p.name==='END'){
    const name=p.value.toUpperCase()
    if(stack.pop()!==name)throw Error('Mismatched iCalendar component.')
    if(name==='VEVENT'){groups.push(current);current=null;if(groups.length>MAX_EVENTS)throw Error('Import at most 500 calendar event definitions at a time.')}
    if(!stack.length&&name!=='VCALENDAR')throw Error('Invalid iCalendar container.')
  }else{
    if(!stack.length)throw Error('Property outside VCALENDAR.')
    if(current&&stack.at(-1)==='VEVENT')current.push(p)
  }
 }
 if(stack.length||rootCount!==1)throw Error('Incomplete iCalendar file.')
 return groups
}
function ruleFor(property,first,zone){
 if(!property)return {frequency:'ONCE',interval:1}
 if(Object.keys(property.params).length)throw Error('Unsupported recurrence parameters.')
 const raw={}
 for(const piece of property.value.toUpperCase().split(';')){
  const [key,value,...rest]=piece.split('=')
  if(!key||!value||rest.length||Object.hasOwn(raw,key)||!['FREQ','COUNT','UNTIL','INTERVAL','BYDAY','WKST'].includes(key))throw Error('Unsupported recurrence rule.')
  raw[key]=value
 }
 if(!['DAILY','WEEKLY','MONTHLY'].includes(raw.FREQ)||raw.COUNT&&raw.UNTIL)throw Error('Unsupported recurrence frequency or end.')
 const integer=(v,max)=>/^\d+$/.test(v)&&Number(v)>=1&&Number(v)<=max
 if(raw.INTERVAL&&!integer(raw.INTERVAL,365)||raw.COUNT&&!integer(raw.COUNT,20000)||raw.WKST&&raw.WKST!=='MO')throw Error('Unsupported recurrence interval, count or week start.')
 const weekdays=['SU','MO','TU','WE','TH','FR','SA']
 let byDay
 if(raw.BYDAY){
  if(raw.FREQ!=='WEEKLY')throw Error('Only plain weekday selection in weekly recurrence is supported.')
  byDay=raw.BYDAY.split(',').map(x=>weekdays.indexOf(x))
  if(byDay.includes(-1)||new Set(byDay).size!==byDay.length||!byDay.includes(new Date(dateMs(first.date)).getUTCDay()))throw Error('Unsupported weekly recurrence.')
 }
 let until
 if(raw.UNTIL){
  until=temporal(raw.UNTIL,{},first.zone||zone)
  if(until.allDay!==first.allDay&&!(until.allDay&&!first.allDay))throw Error('Mismatching recurrence end.')
 }
 return {frequency:raw.FREQ,interval:Number(raw.INTERVAL||1),count:raw.COUNT?Number(raw.COUNT):undefined,until,byDay}
}
function occurrenceCandidate(date,first,rule){
 const diff=(dateMs(date)-dateMs(first.date))/DAY
 const dow=new Date(dateMs(date)).getUTCDay()
 if(diff===0)return true
 if(rule.frequency==='ONCE')return false
 if(rule.frequency==='DAILY')return diff%rule.interval===0
 if(rule.frequency==='WEEKLY'){
  const firstDow=(new Date(dateMs(first.date)).getUTCDay()+6)%7
  const week=Math.floor((diff+firstDow)/7)
  return week%rule.interval===0&&(rule.byDay||[new Date(dateMs(first.date)).getUTCDay()]).includes(dow)
 }
 const months=(Number(date.slice(0,4))-Number(first.date.slice(0,4)))*12+Number(date.slice(5,7))-Number(first.date.slice(5,7))
 return months%rule.interval===0&&date.slice(8)===first.date.slice(8)
}
function decodeEvent(props,range){
 const uid=decodedText(single(props,'UID',true).value),summary=decodedText(single(props,'SUMMARY',true).value)
 if(!clean(uid,250)||!clean(summary,250))throw Error('Missing or invalid UID or summary.')
 if(single(props,'STATUS')?.value.toUpperCase()==='CANCELLED')throw Error('Cancelled event omitted.')
 if(props.some(p=>['RECURRENCE-ID','RDATE','EXRULE','DURATION'].includes(p.name)))throw Error('Event overrides, extra dates, recurrence exclusions by rule, or duration are unsupported.')
 const start=single(props,'DTSTART',true),first=temporal(start.value,start.params,range.timezone)
 const end=single(props,'DTEND'),ending=end?temporal(end.value,end.params,range.timezone):first.allDay?{allDay:true,date:addDays(first.date,1)}:null
 if(!ending||first.allDay!==ending.allDay)throw Error('No supported end time.')
 const duration=first.allDay?(dateMs(ending.date)-dateMs(first.date))/DAY:ending.epoch-first.epoch
 if(duration<=0||duration>(first.allDay?31:31*DAY))throw Error('Invalid or oversized calendar event duration.')
 const rule=ruleFor(single(props,'RRULE'),first,range.timezone)
 const exceptions=new Set()
 for(const prop of props.filter(p=>p.name==='EXDATE'))for(const v of prop.value.split(',')){
  const value=temporal(v,prop.params,range.timezone)
  if(value.allDay!==first.allDay)throw Error('Exception date type mismatch.')
  exceptions.add(first.allDay?value.date:new Date(value.epoch).toISOString())
 }
 const out=[];let count=0
 // Scan only a bounded horizon; cap historical recurrences rather than guess.
 // Include a small timezone margin when projecting to the workspace calendar.
 const scanEnd=addDays(range.end,2)
 if(rule.frequency!=='ONCE'&&(dateMs(scanEnd)-dateMs(first.date))/DAY>20000)throw Error('Recurrence history too old; export a recent calendar subset.')
 if(first.date>scanEnd)return []
 for(let date=first.date;date<=scanEnd;date=addDays(date,1)){
  if(!occurrenceCandidate(date,first,rule))continue
  let begin
  try{begin=first.allDay?date:date===first.date?new Date(first.epoch).toISOString():new Date(zonedInstant(date,first.time,first.zone)).toISOString()}
  catch{throw Error('Recurring time becomes ambiguous or nonexistent; export explicit occurrences.')}
  if(rule.until&&(rule.until.allDay?date>rule.until.date:Date.parse(begin)>rule.until.epoch))break
  count++
  if(rule.count&&count>rule.count)break
  if(!exceptions.has(begin)){
   const finish=first.allDay?addDays(date,duration):new Date(Date.parse(begin)+duration).toISOString()
   const occ={uid,title:summary,allDay:first.allDay,start:begin,end:finish}
   const view=calendarDisplay(occ,range.timezone)
   if(view.start<=range.end&&(occ.allDay?occ.end>range.start:view.end>=range.start))out.push(occ)
   if(out.length>MAX_OCCURRENCES)throw Error('Calendar exceeds the 200 occurrence limit.')
  }
  if(rule.frequency==='ONCE'||rule.count&&count===rule.count)break
 }
 return out
}
export function parseCalendarSnapshot(text,{start,end,timezone}){
 if(!sameDateRange(start,end)||!zoneValid(timezone))throw Error('Choose a valid calendar range up to 93 days and a known timezone.')
 const groups=eventGroups(text),byUID=new Map(),warnings=[]
 let skipped=0,duplicates=0
 for(const props of groups){
  let key
  try{key=decodedText(single(props,'UID',true).value);if(!clean(key,250))throw Error('Invalid UID.')}
  catch{skipped++;warnings.push('Event omitted: invalid identifier.');continue}
  if(!byUID.has(key))byUID.set(key,[])
  byUID.get(key).push(props)
 }
 const occurrences=[]
 for(const events of byUID.values()){
  // A detached recurrence replacement can change occurrence semantics; skip
  // the group rather than double-count or display cancelled evidence.
  if(events.length!==1){duplicates+=events.length;warnings.push('Duplicate UID or recurrence override group omitted.');continue}
  try{occurrences.push(...decodeEvent(events[0],{start,end,timezone}))}
  catch(error){skipped++;warnings.push('Event omitted: '+error.message)}
  if(occurrences.length>MAX_OCCURRENCES)throw Error('Calendar exceeds the 200 occurrence limit; choose a smaller date range.')
 }
 const sorted=occurrences.sort((a,b)=>a.start.localeCompare(b.start)||a.uid.localeCompare(b.uid))
 return {start,end,timezone,occurrences:sorted,definitionCount:groups.length,skipped,duplicates,warnings:[...new Set(warnings)].slice(0,20)}
}
function occKey(v){return JSON.stringify([v.uid,v.start,v.allDay])}
function occInterval(occ,zone){
 try{return occ.allDay?[zonedInstant(occ.start,'00:00:00',zone),zonedInstant(occ.end,'00:00:00',zone)]:[Date.parse(occ.start),Date.parse(occ.end)]}
 catch{return null}
}
function overlap(a,b,zone){
 const x=occInterval(a,zone),y=occInterval(b,zone)
 return x&&y&&x[0]<y[1]&&y[0]<x[1]
}
function localEvents(rows,start,end,zone){
 const result=[]
 for(const row of rows){
  if(row.type!=='Event'||!validDate(row.date)||!validTime(row.time)||!validTime(row.end)||row.time>=row.end)continue
  for(let date=start;date<=end;date=addDays(date,1)){
   if(date<row.date||row.until&&date>row.until)continue
   const diff=(dateMs(date)-dateMs(row.date))/DAY
   if(date!==row.date&&!(row.repeat==='Daily'||row.repeat==='Weekly'&&diff%7===0||row.repeat==='Monthly'&&date.slice(8)===row.date.slice(8)))continue
   try{result.push({uid:'lifeos:'+row.id,title:row.title,allDay:false,start:new Date(zonedInstant(date,row.time+':00',zone)).toISOString(),end:new Date(zonedInstant(date,row.end+':00',zone)).toISOString()})}catch{}
   if(result.length>5000)throw Error('Too many local events for conflict review; reduce the snapshot date range.')
  }
 }
 return result
}
export function reviewCalendarSnapshot(snapshot,rows,source,workspaceZone=snapshot.timezone){
 if(!zoneValid(workspaceZone))throw Error('Invalid workspace timezone.')
 const existing=rows.map(row=>parseIntegrationNote(row)).filter(note=>note?.kind==='calendar'&&foldKey(note.source)!==foldKey(source))
 const other=existing.flatMap(n=>n.data.occurrences.map(occ=>({...occ,zone:n.data.timezone})))
 const local=localEvents(rows,addDays(snapshot.start,-1),addDays(snapshot.end,1),workspaceZone)
 const seen=new Set(),duplicate=[],conflicts=[],fresh=[]
 for(const occ of snapshot.occurrences){
  const key=occKey(occ)
  if(seen.has(key)||other.some(candidate=>occKey(candidate)===key||(candidate.start===occ.start&&candidate.end===occ.end&&foldKey(candidate.title)===foldKey(occ.title)))||local.some(candidate=>candidate.start===occ.start&&candidate.end===occ.end&&foldKey(candidate.title)===foldKey(occ.title)))duplicate.push(occ)
  else fresh.push(occ)
  seen.add(key)
  const withOther=[...local,...other].filter(candidate=>occKey(candidate)!==key&&overlap(occ,candidate,workspaceZone)).map(candidate=>candidate.title)
  const withImported=snapshot.occurrences.filter(candidate=>candidate!==occ&&occKey(candidate)!==key&&overlap(occ,candidate,workspaceZone)).map(candidate=>candidate.title)
  if(withOther.length||withImported.length)conflicts.push({occurrence:occ,with:[...new Set([...withOther,...withImported])].slice(0,10)})
 }
 return {fresh,duplicate,conflicts}
}

export function repositoryURL(value){
 if(typeof value!=='string'||!safeURL(value))return null
 try{
  const url=new URL(value),path=url.pathname.replace(/\/$/,'')
  if(url.protocol!=='https:'||url.host!=='github.com'||url.search||url.hash||!/^\/[A-Za-z0-9-]{1,39}\/[A-Za-z0-9_.-]{1,100}$/.test(path)||path.endsWith('.git')||path.split('/').some(p=>p==='.'||p==='..'))return null
  return 'https://github.com'+path
 }catch{return null}
}
const statuses=['queued','in_progress','completed','requested','waiting','pending','action_required','cancelled','failure','neutral','skipped','stale','success','timed_out']
const conclusions=['action_required','cancelled','failure','neutral','skipped','stale','success','timed_out','startup_failure']
const validSHA=s=>typeof s==='string'&&/^[a-f0-9]{7,64}$/i.test(s)
const positiveInt=s=>Number.isSafeInteger(s)&&s>0
function publicItemURL(url,repo,kind,expected){
 if(!safeURL(url)||!repositoryURL(repo))return false
 const prefix=repo.toLowerCase()+(kind==='run'?'/actions/runs/':'/issues/')
 return url.toLowerCase()===prefix+expected&&url.startsWith('https://')
}
function runValid(run,repo,{allowMissingTime=false}={}){
 return exactKeys(run,['id','title','status','conclusion','updatedAt','sha','url'])&&positiveInt(run.id)&&clean(run.title,250)&&statuses.includes(run.status)&&(run.conclusion===null||conclusions.includes(run.conclusion))&&(run.status==='completed'||run.conclusion===null)&&(validTimestamp(run.updatedAt)||allowMissingTime&&run.updatedAt===null)&&validSHA(run.sha)&&publicItemURL(run.url,repo,'run',run.id)
}
function issueValid(issue,repo,{allowMissingTime=false}={}){
 return exactKeys(issue,['number','title','state','updatedAt','url'])&&positiveInt(issue.number)&&clean(issue.title,250)&&['open','closed'].includes(issue.state)&&(validTimestamp(issue.updatedAt)||allowMissingTime&&issue.updatedAt===null)&&publicItemURL(issue.url,repo,'issue',issue.number)
}
function unique(values,key){return new Set(values.map(key)).size===values.length}
export function parseGitHubSnapshot(text,repository){
 const repo=repositoryURL(repository)
 if(!repo)throw Error('Enter the exact HTTPS URL of a public GitHub repository.')
 if(typeof text!=='string'||new TextEncoder().encode(text).length>MAX_BYTES)throw Error('Choose a GitHub JSON snapshot up to 256 KiB.')
 let payload
 try{payload=JSON.parse(text)}catch{throw Error('GitHub snapshot is not valid JSON.')}
 if(!exactKeys(payload,['repository','runs','issues'])||!object(payload.repository))throw Error('Use an object containing repository, runs, and issues from GitHub API responses.')
 const meta=payload.repository
 if(meta.private!==false||typeof meta.full_name!=='string'||typeof meta.html_url!=='string'||meta.full_name.toLowerCase()!==repo.slice('https://github.com/'.length).toLowerCase()||repositoryURL(meta.html_url)?.toLowerCase()!==repo.toLowerCase())throw Error('Repository metadata must match the selected public repository.')
 const runs=Array.isArray(payload.runs)?payload.runs:payload.runs?.workflow_runs
 if(!Array.isArray(runs)||!Array.isArray(payload.issues)||runs.length>80||payload.issues.length>80)throw Error('Provide at most 80 workflow runs and 80 issue records.')
 const savedRuns=runs.map(r=>{
  if(!object(r)||r.repository&&r.repository.full_name?.toLowerCase()!==meta.full_name.toLowerCase())throw Error('A run belongs to another repository.')
  const normalized={id:r.id,title:r.name||r.display_title,status:r.status,conclusion:r.conclusion??null,updatedAt:r.updated_at,sha:r.head_sha,url:r.html_url}
  if(!runValid(normalized,repo))throw Error('Invalid or mismatching workflow run metadata.')
  return normalized
 })
 const savedIssues=[]
 let pullRequestsOmitted=0
 for(const item of payload.issues){
  if(!object(item))throw Error('Invalid issue record.')
  if(item.pull_request){pullRequestsOmitted++;continue}
  const normalized={number:item.number,title:item.title,state:item.state,updatedAt:item.updated_at,url:item.html_url}
  if(!issueValid(normalized,repo))throw Error('Invalid or mismatching issue metadata.')
  savedIssues.push(normalized)
 }
 if(!unique(savedRuns,r=>r.id)||!unique(savedIssues,r=>r.number))throw Error('Duplicate workflow run or issue identifiers.')
 const newest=(a,b)=>b.updatedAt.localeCompare(a.updatedAt)
 return {repository:repo,visibility:'public',runs:savedRuns.sort(newest),issues:savedIssues.sort(newest),pullRequestsOmitted}
}

function calendarValid(d){
 if(!exactKeys(d,['start','end','timezone','occurrences','definitionCount','skipped','duplicates','warnings'])||!sameDateRange(d.start,d.end)||!zoneValid(d.timezone)||!Array.isArray(d.occurrences)||d.occurrences.length>MAX_OCCURRENCES||!Array.isArray(d.warnings)||d.warnings.length>20||!d.warnings.every(w=>clean(w,250)))return false
 if(![d.definitionCount,d.skipped,d.duplicates].every(v=>Number.isSafeInteger(v)&&v>=0&&v<=MAX_EVENTS)||d.skipped+d.duplicates>d.definitionCount)return false
 return unique(d.occurrences,occKey)&&d.occurrences.every(o=>{
  if(!exactKeys(o,['uid','title','allDay','start','end'])||!clean(o.uid,250)||!clean(o.title,250)||typeof o.allDay!=='boolean')return false
  const timestamps=o.allDay?validDate(o.start)&&validDate(o.end)&&dateMs(o.end)-dateMs(o.start)<=31*DAY:isoUTC(o.start)&&isoUTC(o.end)&&Date.parse(o.end)-Date.parse(o.start)<=31*DAY
  if(!timestamps||o.start>=o.end)return false
  try{const v=calendarDisplay(o,d.timezone);return v.start<=d.end&&(o.allDay?o.end>d.start:v.end>=d.start)}catch{return false}
 })
}
function githubValid(d){
 return exactKeys(d,['repository','visibility','runs','issues','pullRequestsOmitted'])&&['public','private'].includes(d.visibility)&&repositoryURL(d.repository)===d.repository&&Array.isArray(d.runs)&&d.runs.length<=80&&d.runs.every(r=>runValid(r,d.repository,{allowMissingTime:d.visibility==='private'}))&&unique(d.runs,r=>r.id)&&Array.isArray(d.issues)&&d.issues.length<=80&&d.issues.every(r=>issueValid(r,d.repository,{allowMissingTime:d.visibility==='private'}))&&unique(d.issues,r=>r.number)&&Number.isSafeInteger(d.pullRequestsOmitted)&&d.pullRequestsOmitted>=0&&d.pullRequestsOmitted+d.issues.length<=80
}
const sensitiveText=/(?:\b[\w.+-]+@[\w.-]+\.[a-z]{2,}\b|(?:\b(?:token|password|api[_ -]?key|secret|credential)\s*[:=])|\b(?:hf_[A-Za-z0-9]{15,}|gh[pousr]_[A-Za-z0-9]{15,}|KGAT_[A-Za-z0-9]{10,})\b|\+?\d[\d .()-]{8,}\d)/i
export function cmsDraft(data){
 if(!exactKeys(data,['publicTitle','publicUrl','summary','state','reviewedAt'])||!clean(data.publicTitle,120)||!safeURL(data.publicUrl)||!data.publicUrl.startsWith('https://')||!boundedText(data.summary,500)||!['Draft','Approved for manual handoff','Withdrawn'].includes(data.state))throw Error('Use a short public title, a safe HTTPS URL and a brief public summary.')
 const u=new URL(data.publicUrl)
 if(u.search||u.hash)throw Error('Use a plain public link without query strings or fragments.')
 if([data.publicTitle,data.summary,data.publicUrl].some(v=>sensitiveText.test(v)))throw Error('Remove contact details, secret-like strings or credentials before review.')
 if(data.state==='Draft'&&data.reviewedAt!==null||data.state!=='Draft'&&!isoUTC(data.reviewedAt))throw Error('Invalid manual review date.')
 return data
}
export function redactedDiagnostics(rows,{sync='unknown',online=true,secure=true}={}){
 const known=['Preferences','Project','Course','Assessment','Dataset','Experiment','Paper','Application','ProfileItem','Task','Event','Note','Document','Account','Budget','SavingsGoal','Subscription','Transaction']
 const counts=Object.fromEntries(known.map(type=>[type,0]))
 for(const row of rows)if(Object.hasOwn(counts,row.type))counts[row.type]++
 const allowedSync=['up-to-date','paused','offline','unknown']
 return {recordCount:rows.length,counts,online:Boolean(online),secureContext:Boolean(secure),syncState:allowedSync.includes(sync)?sync:'unknown',diagnosticScope:'local-summary-only'}
}
function diagnosticsValid(d){
 if(!exactKeys(d,['recordCount','counts','online','secureContext','syncState','diagnosticScope'])||!Number.isSafeInteger(d.recordCount)||d.recordCount<0||!object(d.counts)||d.diagnosticScope!=='local-summary-only'||typeof d.online!=='boolean'||typeof d.secureContext!=='boolean'||!['up-to-date','paused','offline','unknown'].includes(d.syncState))return false
 const keys=Object.keys(redactedDiagnostics([]).counts)
 return Object.keys(d.counts).length===keys.length&&keys.every(k=>Object.hasOwn(d.counts,k)&&Number.isSafeInteger(d.counts[k])&&d.counts[k]>=0)&&Object.values(d.counts).reduce((a,b)=>a+b,0)<=d.recordCount
}
export function isIntegrationNote(row){
 return row?.type==='Note'&&(row.folder===INTEGRATION_FOLDER||row.tags===INTEGRATION_TAG)
}
export function parseIntegrationNote(row,rows){
 if(!isIntegrationNote(row)||row.folder!==INTEGRATION_FOLDER||row.tags!==INTEGRATION_TAG||typeof row.notes!=='string'||row.notes.length>100000||!clean(row.title,500))return null
 try{
  const parsed=JSON.parse(row.notes)
  if(!exactKeys(parsed,['format','kind','source','importedAt','data'])||parsed.format!==FORMAT||!clean(parsed.source,120)||!isoUTC(parsed.importedAt))return null
  const links=row.linkedIds||[]
  if(!Array.isArray(links)||links.length>1||links.some(id=>typeof id!=='string'||!uuid.test(id)||id===row.id)||(['calendar','diagnostics'].includes(parsed.kind)&&links.length))return null
  if(rows&&links.some(id=>!rows.some(r=>r.id===id&&r.type==='Project')))return null
  const ok=parsed.kind==='calendar'?calendarValid(parsed.data):parsed.kind==='github'?githubValid(parsed.data):parsed.kind==='cms'?Boolean(cmsDraft(parsed.data)):parsed.kind==='diagnostics'?diagnosticsValid(parsed.data):false
  return ok?parsed:null
 }catch{return null}
}
export function integrationNote(kind,source,data,importedAt,existing={},linkedIds=[]){
 const title=kind==='calendar'?'Calendar snapshot · '+source:kind==='github'?'GitHub snapshot · '+source:kind==='cms'?'Public link review · '+source:'Redacted diagnostics · '+importedAt.slice(0,10)
 const row={...existing,type:'Note',title:title.slice(0,500),folder:INTEGRATION_FOLDER,tags:INTEGRATION_TAG,date:importedAt.slice(0,10),notes:JSON.stringify({format:FORMAT,kind,source,importedAt,data}),linkedIds}
 if(!parseIntegrationNote(row))throw Error('Invalid or oversized integration snapshot.')
 return row
}
