import {validDate,validTime,safeURL,validFileVersion,uuid} from './validation.js'
import {isResearchNote,parseResearchNote} from './research-model.js'

const types=new Set('Preferences Project Course Assessment Dataset Experiment Paper Application ProfileItem Task Event Note Document Account Budget SavingsGoal Subscription Transaction'.split(' '))
const present=v=>v!==''&&v!=null
const dateKeys=['date','interview','followup','until']
const linkKeys=['projectId','courseId','datasetId','account','destination','subscription','parentId','dependencyId','linkId','applicationId']
/** Validate ordinary editor writes as well as import/restore. DB constraints remain authoritative. */
export function assertWorkspaceInput(row){
 if(!row||!types.has(row.type)||typeof row.title!=='string'||!row.title.trim()||row.title.length>500||row.title.includes('\0'))throw Error('Enter a valid record title.')
 if(row.id&&!uuid.test(row.id))throw Error('Invalid record identifier.')
 for(const k of dateKeys)if(present(row[k])&&!validDate(row[k]))throw Error('Enter a valid calendar date for '+k+'.')
 for(const k of ['time','end'])if(present(row[k])&&!validTime(row[k]))throw Error('Enter a time between 00:00 and 23:59.')
 if(row.type==='Event'&&(!validDate(row.date)||!validTime(row.time)||!validTime(row.end)||row.time>=row.end||row.until&&row.until<row.date))throw Error('Choose a valid event date and time range.')
 for(const k of ['url','repository','demo'])if(present(row[k])&&!safeURL(row[k]))throw Error('Use a public HTTP(S) link without embedded credentials.')
 for(const k of linkKeys)if(present(row[k])&&(!uuid.test(row[k])||row.id===row[k]))throw Error('Invalid record reference.')
 for(const k of ['linkedIds','completions'])if(present(row[k])&&(!Array.isArray(row[k])||row[k].length>1000||!row[k].every(v=>k==='linkedIds'?typeof v==='string'&&uuid.test(v)&&v!==row.id:validDate(v))))throw Error('Invalid linked record or completion date.')
 for(const k of ['notes','abstract','method','results','hypothesis'])if(present(row[k])&&(typeof row[k]!=='string'||row[k].includes('\0')))throw Error('Invalid text content.')
 if(row.type==='Application'&&(!row.organization||typeof row.organization!=='string'||!row.organization.trim()))throw Error('Enter an organization.')
 if(row.type==='Course'){
   if(!present(row.credits)||!Number.isFinite(Number(row.credits))||Number(row.credits)<0||!present(row.scale)||!Number.isFinite(Number(row.scale))||Number(row.scale)<=0)throw Error('Enter valid credits and grading scale.')
   if(present(row.points)&&(!Number.isFinite(Number(row.points))||Number(row.points)<0||Number(row.points)>Number(row.scale)))throw Error('Enter grade points within the selected scale.')
 }
 if(row.type==='Task'&&present(row.minutes)&&(!Number.isInteger(Number(row.minutes))||Number(row.minutes)<0))throw Error('Minutes must be a nonnegative integer.')
 if(isResearchNote(row)&&!parseResearchNote(row))throw Error('Invalid research record metadata. Open Research Mission Control to edit it.')
 if(row.attachment&&!validFileVersion(row.attachment))throw Error('Invalid attachment format or size.')
 return row
}
