import {test} from 'node:test'
import assert from 'node:assert/strict'
import {makeResearchNote,parseResearchNote,isResearchNote,portfolioSummary,normalizeDOI,RESEARCH_FOLDER,RESEARCH_TAG} from '../public/research-model.js'
const id=n=>'abcde000-0000-4000-8000-'+String(n).padStart(12,'0')
const record=(type,n,more={})=>({type,id:id(n),title:'Example '+n,...more})
const paper=(n,more={})=>record('Paper',n,{status:'Accepted',venue:'Example Conference',...more})
const data=record('Dataset',4,{version:'1',license:'CC BY 4.0',url:'https://example.org/datasets/one'})
const accepted=(p,n,more={})=>makeResearchNote({kind:'Evidence',title:'Confirmation '+n,linkedIds:[p.id],fields:{status:p.status,sourceType:'Owner confirmation',confirmedOn:'2026-12-29',titleSnapshot:p.title,authorship:'First author',venue:p.venue,doi:p.doi,...more}},id(n))
const published=(d,n,more={})=>makeResearchNote({kind:'Evidence',title:'Publication '+n,linkedIds:[d.id],fields:{status:'Published',sourceType:'Publication source',sourceUrl:d.url,confirmedOn:'2026-12-29',titleSnapshot:d.title,version:d.version,license:d.license,publicationDate:'2026-12-28',recordCount:100,variableCount:10,...more}},id(n))
const create=(kind,fields,links,n=90,rows)=>makeResearchNote({kind,title:'Example research note',fields,linkedIds:links},id(n),rows)

test('structured record envelope preserves only supported fields and reserved markers',()=>{
 const note=create('Literature',{status:'Reviewed',year:'2025',doi:'https://doi.org/10.1234/ABC',summary:'Review only'},[])
 assert.equal(note.folder,RESEARCH_FOLDER)
 assert.equal(note.tags,RESEARCH_TAG)
 assert.equal(parseResearchNote(note).fields.year,2025)
 assert.equal(parseResearchNote(note).fields.doi,'10.1234/abc')
 assert.equal(normalizeDOI('javascript:alert(1)'),'')
 assert.equal(parseResearchNote({...note,tags:'other'}),null)
 assert.equal(isResearchNote({...note,tags:'other'}),true)
 assert.equal(parseResearchNote({...note,notes:'{}'}),null)
 assert.throws(()=>create('Literature',{status:'Reading',password:'synthetic'},[]),/Unsupported/)
 assert.throws(()=>create('Literature',{status:'Reviewed',sourceUrl:'https://example.com?api_key=synthetic'},[]),/Invalid/)
})

test('experiment lifecycle checks dates, scope and typed existence',()=>{
 const experiment=record('Experiment',1)
 const plan={status:'Planned',scope:'Development'}
 const run={status:'Running',scope:'Exploratory proxy',startedOn:'2026-12-28'}
 assert.doesNotThrow(()=>create('Experiment run',plan,[experiment.id],90,[experiment]))
 assert.throws(()=>create('Experiment run',{...plan,startedOn:'2026-12-28'},[experiment.id]),/planned/)
 assert.throws(()=>create('Experiment run',{...run,endedOn:'2026-12-29'},[experiment.id]),/running/)
 assert.throws(()=>create('Experiment run',{...run,status:'Completed',endedOn:'2026-12-27',outcome:'Done'},[experiment.id]),/precede/)
 assert.throws(()=>create('Experiment run',{...run,startedOn:'2026-02-30'},[experiment.id]),/Invalid/)
 assert.throws(()=>create('Experiment run',plan,[data.id],90,[data]),/one experiment/)
 assert.throws(()=>create('Experiment run',plan,[experiment.id],90,[]),/missing/)
})

test('non-metric artifacts do not require fabricated metrics and verified claims require evidence',()=>{
 const experiment=record('Experiment',1),doc=record('Document',2),rows=[experiment,doc]
 const base={status:'Verified',scope:'Locked test',split:'Held out',measuredOn:'2026-12-29'}
 const table=create('Result',{...base,artifactType:'Table',caption:'Synthetic table'},[experiment.id,doc.id],90,rows)
 assert.equal(parseResearchNote(table,rows).fields.artifactType,'Table')
 assert.throws(()=>create('Result',{...base,artifactType:'Table',caption:'Synthetic table',value:0},[experiment.id,doc.id]),/invented/)
 assert.throws(()=>create('Result',{...base,metric:'Accuracy',value:0.9},[experiment.id],90,rows),/evidence/)
 assert.doesNotThrow(()=>create('Result',{...base,metric:'Accuracy',value:0.9,artifactUrl:'https://example.org/result'},[experiment.id],90,rows))
})

test('portfolio counts only distinct explicitly verified linked records',()=>{
 const p1=paper(1),p2=paper(2,{title:'Another paper'}),p3=paper(3,{title:'Third paper'}),p4=paper(5),d2=record('Dataset',6,{...data,id:id(6),title:'Unconfirmed dataset',url:'https://example.org/other'})
 const rows=[p1,p2,p3,p4,data,d2,accepted(p1,10),accepted(p2,11),accepted(p3,12),published(data,13)]
 const summary=portfolioSummary(rows)
 assert.equal(summary.paperCount,3)
 assert.equal(summary.acceptedCount,3)
 assert.equal(summary.publishedPaperCount,0)
 assert.equal(summary.datasetCount,1)
 assert.equal(summary.papers[0].evidence.kind,'Evidence')
 assert.equal(summary.papers[0].record.id,p1.id)
 assert.equal(portfolioSummary([p1,p2,p3,p4,data,d2]).paperCount,0)
})

test('conflicting authorship, duplicate identities and stale evidence are excluded',()=>{
 const p=paper(1,{doi:'10.1234/ABC'}),fresh=accepted(p,10),contradiction=accepted(p,11,{authorship:'Second author'})
 assert.equal(portfolioSummary([p,fresh,contradiction]).paperCount,0)
 assert.equal(portfolioSummary([p,fresh,contradiction]).conflicts.length,1)
 assert.equal(portfolioSummary([p,fresh,accepted(p,12,{confirmedOn:'2026-12-30'})]).paperCount,1)
 assert.equal(parseResearchNote(fresh,[{...p,title:'Changed'}]),null)
 assert.ok(parseResearchNote(fresh))
 assert.equal(portfolioSummary([{...p,title:'Changed'},fresh]).paperCount,0)
 const duplicate=paper(2,{title:'Different title',doi:p.doi})
 assert.equal(portfolioSummary([p,duplicate,fresh,accepted(duplicate,13)]).paperCount,0)
 assert.equal(portfolioSummary([p,{...fresh,linkedIds:[id(5)]}]).paperCount,0)
})

test('dataset publication evidence checks matching source, version, license and counts',()=>{
 const valid=published(data,10)
 assert.equal(parseResearchNote(valid,[data]).fields.recordCount,100)
 assert.equal(portfolioSummary([data,valid]).datasetCount,1)
 assert.equal(portfolioSummary([data,published(data,11,{sourceUrl:'https://example.org/datasets/other'})]).datasetCount,0)
 assert.equal(portfolioSummary([{...data,version:'2'},valid]).datasetCount,0)
 assert.throws(()=>published(data,11,{sourceType:'Owner confirmation'}),/publication source/)
 assert.throws(()=>published(data,11,{recordCount:'1.5'}),/Invalid/)
 assert.throws(()=>published(data,11,{publicationDate:'2027-01-01'}),/cannot follow/)
})

test('published papers need a publication source and are counted separately',()=>{
 const p=paper(1,{status:'Published',url:'https://example.org/paper'})
 assert.throws(()=>accepted(p,10),/publication source/)
 const evidence=accepted(p,11,{sourceType:'Publication source',sourceUrl:p.url})
 const summary=portfolioSummary([p,evidence])
 assert.equal(summary.acceptedCount,0)
 assert.equal(summary.publishedPaperCount,1)
 assert.equal(summary.paperCount,1)
})
test('manuscripts may cite multiple papers and store private LaTeX text',()=>{
 const p1=paper(1),p2=paper(2)
 const n=create('Manuscript',{status:'Draft',latexDraft:'\documentclass{article}',sectionChecklist:'[ ] Abstract'},[p1.id,p2.id],90,[p1,p2])
 assert.equal(parseResearchNote(n,[p1,p2]).fields.sectionChecklist,'[ ] Abstract')
})
