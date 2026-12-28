import {test} from 'node:test'
import assert from 'node:assert/strict'
import {makeAcademicCareerNote,parseAcademicCareerNote,isAcademicCareerNote,academicCareerSummary,traceableCV,cvLatex} from '../public/academic-career-model.js'
const id=n=>'abcde000-0000-4000-8000-'+String(n).padStart(12,'0')
const row=(type,n,extra={})=>({type,id:id(n),title:'Example '+n,...extra})
const note=(kind,n,fields,links=[],rows)=>makeAcademicCareerNote({kind,title:'Structured '+n,fields,linkedIds:links.map(r=>r.id||r)},id(n),rows)
const owner={verification:'Owner confirmed',confirmedOn:'2026-12-29'}
const src={verification:'Source confirmed',confirmedOn:'2026-12-29'}
const transcript={institution:'Example institution',program:'Example degree',asOf:'2026-12-20',cgpa:'3.8',scale:'4',gradedCredits:100}
const course=row('Course',1,{credits:3,points:4,scale:4})
const job=row('Application',2,{organization:'Example company',status:'Saved',date:'2027-01-02',url:'https://example.org/jobs/one'})
const cv=row('ProfileItem',3,{kind:'CV version'})
const proof=row('Project',4)
const doc=row('Document',5)
const circular={titleSnapshot:job.title,organizationSnapshot:job.organization,deadline:job.date,description:'Example job description.',requiredSkills:'Example ability',checkedOn:'2026-12-28',...src,sourceUrl:job.url}
const criterion={criterion:'Example ability',category:'Required',match:'Supported',proofTitle:proof.title,rationale:'Reviewed supporting project',circularCheckedOn:'2026-12-28',...owner}
test('transcript CGPA remains separate from credit-weighted local estimate',()=>{
 const confirmed=note('Transcript',10,{...transcript,...owner})
 const unconfirmed=note('Transcript',11,{...transcript,cgpa:3.9,verification:'Unverified'})
 const result=academicCareerSummary([course,confirmed,unconfirmed])
 assert.equal(result.ledger.cgpa,4)
 assert.equal(result.transcripts.length,1)
 assert.equal(result.transcripts[0].fields.cgpa,3.8)
 const conflict=note('Transcript',12,{...transcript,cgpa:3.7,...owner})
 assert.equal(academicCareerSummary([confirmed,conflict]).transcripts.length,0)
 assert.throws(()=>note('Transcript',13,{...transcript,cgpa:4.1,...owner}),/exceeds/)
})
test('degree audits and study plans validate dates, links and lifecycle',()=>{
 const audit=note('Degree audit',12,{institution:'Example',program:'Degree',requiredCredits:'140',earnedCredits:'142',asOf:'2026-12-20',status:'Requirements complete',...owner})
 assert.equal(academicCareerSummary([audit]).audits.length,1)
 const p={status:'Planned',topic:'Example lesson',priority:'High',studyDate:'2026-12-29',plannedMinutes:45}
 assert.doesNotThrow(()=>note('Study plan',13,p,[course],[course]))
 assert.throws(()=>note('Study plan',13,{...p,studyDate:'2026-02-30'},[course]),/Invalid/)
 assert.throws(()=>note('Study plan',13,{...p,status:'Completed'},[course]),/completion date/)
 assert.throws(()=>note('Study plan',13,p,[proof],[proof]),/wrong-type/)
})
test('strict reserved note markers, source dates and credential links',()=>{
 const n=note('Transcript',10,{...transcript,...owner})
 assert.ok(isAcademicCareerNote({...n,tags:'other'}))
 assert.equal(parseAcademicCareerNote({...n,tags:'other'}),null)
 assert.equal(parseAcademicCareerNote({...n,notes:'{}'}),null)
 assert.throws(()=>note('Transcript',10,{...transcript,...owner,password:'synthetic'}),/Unsupported/)
 assert.throws(()=>note('Transcript',10,{...transcript,...src,sourceUrl:'https://example.org?tOkEn=synthetic'}),/Invalid/)
 assert.throws(()=>note('Transcript',10,{...transcript,verification:'Unverified',confirmedOn:'2026-12-29'}),/Unverified/)
 assert.throws(()=>note('Transcript',10,{...transcript,...src},[],[]),/source URL/)
 assert.ok(note('Transcript',10,{...transcript,...src},[doc],[doc]))
})
test('internship circular snapshot and date-linked criteria gate fit, never auto-apply',()=>{
 const n=note('Internship circular',10,circular,[job],[job])
 const c=note('JD criterion',11,criterion,[job,proof],[job,proof])
 const rows=[job,proof,n,c]
 const a=academicCareerSummary(rows).applications[0]
 assert.equal(a.record.status,'Saved')
 assert.equal(a.fit.required.supported,1)
 assert.equal(academicCareerSummary([job,proof,c]).applications[0].fit.required.unknown,1)
 assert.equal(academicCareerSummary([{...job,title:'Changed role'},proof,n,c]).applications[0].circular,null)
 const stale=note('JD criterion',12,{...criterion,circularCheckedOn:'2026-12-27'},[job,proof])
 assert.equal(academicCareerSummary([job,proof,n,stale]).applications[0].fit.required.unknown,1)
 assert.throws(()=>note('JD criterion',11,{...criterion,proofTitle:'Another project'},[job,proof],[job,proof]),/matching evidence/)
 assert.throws(()=>note('Internship circular',10,{...circular,sourceUrl:'https://example.org/other'},[job],[job]),/match/)
})
test('interview follow-up completion dates and application links are strict',()=>{
 const f={stage:'Follow-up',status:'Scheduled',scheduledOn:'2027-01-01',verification:'Unverified'}
 assert.ok(note('Interview & follow-up',10,f,[job],[job]))
 assert.throws(()=>note('Interview & follow-up',10,{...f,status:'Completed',completedOn:'2026-12-30'},[job],[job]),/precede/)
 assert.throws(()=>note('Interview & follow-up',10,f,[course],[course]),/wrong-type/)
})
test('traceable CV exports only verified linked statements and escapes LaTeX',()=>{
 const d=note('CV draft',10,{displayName:'Example Name',headline:'Backend Engineer',version:'1',status:'Reviewed',summary:'PRIVATE DRAFT NOT EXPORTED',...owner},[cv,job],[cv,job])
 const verified=note('CV claim',11,{section:'Projects',claim:'Implemented API & validation (100%)',proofTitle:proof.title,...owner},[cv,proof],[cv,proof])
 const unverified=note('CV claim',12,{section:'Awards',claim:'UNVERIFIED CLAIM',proofTitle:proof.title,verification:'Unverified'},[cv,proof],[cv,proof])
 const r=traceableCV(d.id,[cv,job,proof,d,verified,unverified])
 assert.equal(r.claims.length,1)
 assert.match(r.text,/Implemented API/)
 assert.ok(!r.text.includes('UNVERIFIED')&&!r.text.includes('PRIVATE DRAFT'))
 assert.match(cvLatex(r.text),/API \\& validation \(100\\%\)/)
 assert.throws(()=>traceableCV(d.id,[cv,job,{...proof,title:'Changed'},d,verified]),/at least one confirmed/)
 const paper=row('Paper',6,{status:'Accepted',venue:'Example venue'})
 assert.throws(()=>note('CV claim',13,{section:'Research',claim:'Accepted publication',proofTitle:paper.title,...owner},[cv,paper],[cv,paper]),/Research evidence/)
})
