import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {parseCalendarSnapshot,reviewCalendarSnapshot,calendarDisplay,zonedInstant,parseGitHubSnapshot,repositoryURL,cmsDraft,redactedDiagnostics,integrationNote,isIntegrationNote,parseIntegrationNote} from '../public/integration-model.js'

const range={start:'2026-03-01',end:'2026-03-21',timezone:'UTC'}
const event=(body)=>'BEGIN:VEVENT\r\n'+body+'\r\nEND:VEVENT'
const calendar=(...events)=>'BEGIN:VCALENDAR\r\nVERSION:2.0\r\n'+events.join('\r\n')+'\r\nEND:VCALENDAR\r\n'
const basic=event('UID:abc@example.invalid\r\nSUMMARY:Research\\, notes and\r\n  review\r\nDTSTART:20260303T100000Z\r\nDTEND:20260303T110000Z\r\nDESCRIPTION:Not retained\r\nATTENDEE:mailto:private@example.invalid\r\nBEGIN:VALARM\r\nTRIGGER:-PT15M\r\nEND:VALARM')
const stamp='2026-03-01T10:00:00.000Z'
test('ICS unfolds text; excludes nonessential sensitive fields and validates occurrence types',()=>{
 const snapshot=parseCalendarSnapshot(calendar(basic,event('UID:all-day\r\nSUMMARY:Exam day\r\nDTSTART;VALUE=DATE:20260305')),range)
 assert.equal(snapshot.definitionCount,2)
 assert.deepEqual(snapshot.occurrences,[{uid:'abc@example.invalid',title:'Research, notes and review',allDay:false,start:'2026-03-03T10:00:00.000Z',end:'2026-03-03T11:00:00.000Z'},{uid:'all-day',title:'Exam day',allDay:true,start:'2026-03-05',end:'2026-03-06'}])
 assert(!JSON.stringify(snapshot).includes('Not retained'))
 assert(!JSON.stringify(snapshot).includes('private@example.invalid'))
 assert.match(calendarDisplay(snapshot.occurrences[0],'Asia/Dhaka').when,/16:00/)
 const note=integrationNote('calendar','Public example',snapshot,stamp)
 assert(isIntegrationNote(note))
 assert.equal(parseIntegrationNote(note).kind,'calendar')
})
test('weekly intervals, COUNT and EXDATE preserve actual occurrences; monthly skips missing dates',()=>{
 const weekly=event('UID:weekly\r\nSUMMARY:Weekly session\r\nDTSTART:20260302T100000Z\r\nDTEND:20260302T110000Z\r\nRRULE:FREQ=WEEKLY;BYDAY=MO,WE;INTERVAL=2;COUNT=4\r\nEXDATE:20260304T100000Z')
 const monthly=event('UID:month\r\nSUMMARY:Month end\r\nDTSTART;VALUE=DATE:20260131\r\nRRULE:FREQ=MONTHLY;COUNT=3')
 const data=parseCalendarSnapshot(calendar(weekly,monthly),{...range,end:'2026-04-30'})
 assert.deepEqual(data.occurrences.filter(o=>o.uid==='weekly').map(o=>o.start.slice(0,10)),['2026-03-02','2026-03-16','2026-03-18'])
 assert.deepEqual(data.occurrences.filter(o=>o.uid==='month').map(o=>o.start),['2026-03-31'])
})
test('DST conversion rejects ambiguous and missing wall times; recurrence retains wall-clock time',()=>{
 assert.throws(()=>zonedInstant('2026-03-08','02:30:00','America/New_York'),/Ambiguous/)
 assert.throws(()=>zonedInstant('2026-11-01','01:30:00','America/New_York'),/Ambiguous/)
 const recurrence=event('UID:timezone\r\nSUMMARY:Morning check\r\nDTSTART;TZID=America/New_York:20260307T090000\r\nDTEND;TZID=America/New_York:20260307T100000\r\nRRULE:FREQ=DAILY;COUNT=3')
 const data=parseCalendarSnapshot(calendar(recurrence),range)
 assert.deepEqual(data.occurrences.map(o=>o.start),['2026-03-07T14:00:00.000Z','2026-03-08T13:00:00.000Z','2026-03-09T13:00:00.000Z'])
})
test('invalid dates, duplicate UID overrides and unsupported recurrence are omitted transparently',()=>{
 const invalid=event('UID:bad\r\nSUMMARY:Impossible date\r\nDTSTART;VALUE=DATE:20260230')
 const unsupported=event('UID:rule\r\nSUMMARY:Complex rule\r\nDTSTART;VALUE=DATE:20260301\r\nRRULE:FREQ=YEARLY')
 const override=event('UID:abc@example.invalid\r\nSUMMARY:Detached\r\nDTSTART:20260304T100000Z\r\nRECURRENCE-ID:20260303T100000Z')
 const data=parseCalendarSnapshot(calendar(basic,override,invalid,unsupported),range)
 assert.equal(data.occurrences.length,0)
 assert.equal(data.skipped,2)
 assert.equal(data.duplicates,2)
 assert.equal(data.warnings.length,3)
 assert.throws(()=>parseCalendarSnapshot('BEGIN:VCALENDAR\nBEGIN:VEVENT\nEND:VCALENDAR',range),/Mismatched/)
 assert.throws(()=>parseCalendarSnapshot(calendar(basic),{...range,end:'2027-03-01'}),/93 days/)
})
test('duplicate and conflict review checks existing local recurring events and saved snapshot identities',()=>{
 const snapshot=parseCalendarSnapshot(calendar(basic),range)
 const rows=[
  integrationNote('calendar','first import',snapshot,stamp),
  {id:'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa',type:'Event',title:'Local overlapping meeting',date:'2026-03-01',time:'10:30',end:'11:30',repeat:'Daily'}
 ]
 const review=reviewCalendarSnapshot(snapshot,rows,'second import')
 assert.equal(review.duplicate.length,1)
 assert.deepEqual(review.conflicts[0].with,['Local overlapping meeting'])
 const replacement=reviewCalendarSnapshot(snapshot,rows,'first import')
 assert.equal(replacement.duplicate.length,0)
})
test('GitHub snapshots validate public repo provenance, run identity, issue and PR filtering',()=>{
 const repository='https://github.com/example/project'
 const payload={repository:{private:false,full_name:'example/project',html_url:repository},runs:{workflow_runs:[{id:10,name:'Checks',status:'completed',conclusion:'success',updated_at:'2026-03-01T09:00:00Z',head_sha:'aabbccddeeff',html_url:repository+'/actions/runs/10',actor:{login:'omit'}}]},issues:[{number:1,title:'Fix test',state:'open',updated_at:'2026-03-01T09:00:00Z',html_url:repository+'/issues/1',body:'exclude'},{number:2,pull_request:{}}]}
 const result=parseGitHubSnapshot(JSON.stringify(payload),repository)
 assert.equal(result.pullRequestsOmitted,1)
 assert.equal(result.visibility,'public')
 assert.equal(result.runs[0].conclusion,'success')
 assert(!JSON.stringify(result).includes('omit'))
 assert(!JSON.stringify(result).includes('exclude'))
 assert(parseIntegrationNote(integrationNote('github','example/project',result,stamp)))
 payload.repository.private=true
 assert.throws(()=>parseGitHubSnapshot(JSON.stringify(payload),repository),/public repository/)
 payload.repository.private=false
 payload.runs.workflow_runs[0].html_url='https://github.com/other/project/actions/runs/10'
 assert.throws(()=>parseGitHubSnapshot(JSON.stringify(payload),repository),/mismatching/)
 assert.equal(repositoryURL('https://github.com/example/project?token=secret'),null)
})
test('private connector snapshots permit unspecified run timestamp but public imports do not',()=>{
 const repository='https://github.com/example/project'
 const result={repository,visibility:'private',runs:[{id:111,title:'Tests',status:'completed',conclusion:'success',updatedAt:null,sha:'aabbccd',url:repository+'/actions/runs/111'}],issues:[],pullRequestsOmitted:0}
 assert(parseIntegrationNote(integrationNote('github','Authorized connector',result,stamp)))
 assert.throws(()=>integrationNote('github','Public import',{...result,visibility:'public'},stamp),/Invalid/)
})
test('manual CMS handoff rejects credential-bearing URLs and contact details; verifies related record type',()=>{
 const data={publicTitle:'Example demo',publicUrl:'https://example.org/demo',summary:'An example overview.',state:'Approved for manual handoff',reviewedAt:stamp}
 assert.equal(cmsDraft(data).publicUrl,'https://example.org/demo')
 assert.throws(()=>cmsDraft({...data,summary:'Message me at person@example.org'}),/Remove contact/)
 assert.throws(()=>cmsDraft({...data,publicUrl:'https://example.org/?token=secret'}),/safe HTTPS/)
 const project='aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa'
 const note=integrationNote('cms','Manual review',data,stamp,{},[project])
 assert.equal(parseIntegrationNote(note,[{type:'Task',id:project}]),null)
 assert(parseIntegrationNote(note,[{type:'Project',id:project}]))
 assert.equal(parseIntegrationNote({...note,tags:'wrong'}),null)
})
test('redacted diagnostics contain only explicit counts and flags; reserved notes reject arbitrary metadata',()=>{
 const d=redactedDiagnostics([{type:'Task',title:'Sensitive title',notes:'secret=hidden'}],{sync:'raw token',online:false,secure:true})
 assert.equal(d.counts.Task,1)
 assert.equal(d.syncState,'unknown')
 assert(!JSON.stringify(d).includes('Sensitive'))
 assert(!JSON.stringify(d).includes('hidden'))
 const note=integrationNote('diagnostics','Redacted',d,stamp)
 assert(parseIntegrationNote(note))
 assert.equal(parseIntegrationNote({...note,notes:'{}'}),null)
 assert.equal(parseIntegrationNote({...note,folder:'Other'}),null)
})
test('service worker caches only fixed public offline page and never application/API responses',()=>{
 const js=readFileSync(new URL('../public/service-worker.js',import.meta.url),'utf8'),html=readFileSync(new URL('../public/offline.html',import.meta.url),'utf8')
 assert.match(js,/credentials:'omit'/)
 assert.match(js,/OFFLINE='\/offline.html'/)
 assert.equal((js.match(/cache\.put\(/g)||[]).length,1)
 assert.match(js,/url\.pathname!==\'\/\'\|\|url\.search/)
 assert.match(html,/lifeos-public-offline-v1/)
 assert(!html.includes('app.js'))
})

test('integration panel renders imported text as escaped data and labels source scope',async()=>{
 const {integrationsPage,calendarIntegrationPanel}=await import('../public/integrations.js')
 const malicious=event('UID:sample\r\nSUMMARY:<img src=x onerror=alert(1)>\r\nDTSTART:20260303T100000Z\r\nDTEND:20260303T110000Z')
 const snapshot=parseCalendarSnapshot(calendar(malicious),range)
 const note=integrationNote('calendar','Untrusted <source>',snapshot,stamp)
 const esc=x=>String(x??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;')
 const ctx={rows:[note],settings:{timezone:'UTC'},esc,button:label=>'<button>'+esc(label)+'</button>'}
 const panel=integrationsPage(ctx)
 assert.match(panel,/Integration control center/)
 assert.match(panel,/saved snapshot only/)
 assert.match(panel,/&lt;img src=x onerror=alert\(1\)&gt;/)
 assert(!panel.includes('<img src=x'))
 assert.match(calendarIntegrationPanel(ctx),/Untrusted &lt;source&gt;/)
})

test('public shell worker runtime never stores authenticated HTML or intercepts external API and auth callbacks',async()=>{
 const {runInNewContext}=await import('node:vm')
 const origin='https://lifeos.example.invalid',handlers={},entries=new Map(),deleted=[]
 const publicDoc={ok:true,url:origin+'/offline.html',headers:new Headers({'Content-Type':'text/html;charset=utf-8'}),clone(){return {text:async()=>'<meta content="lifeos-public-offline-v1">'}}}
 let online=true,fetches=0
 const networkDoc={label:'hypothetical private response'}
 const cache={put:async(request,response)=>entries.set(request.url,response),match:async url=>entries.get(url)}
 runInNewContext(readFileSync(new URL('../public/service-worker.js',import.meta.url),'utf8'),{
  self:{location:{origin},addEventListener:(name,fn)=>handlers[name]=fn,skipWaiting:async()=>{},clients:{claim:async()=>{}}},
  Request,Response,URL,caches:{open:async()=>cache,keys:async()=>['lifeos-public-shell-old','another-cache','lifeos-public-shell-v1'],delete:async n=>deleted.push(n)},
  fetch:async request=>{fetches++;if(!online)throw Error('offline');if(request.url===origin+'/offline.html'){assert.equal(request.credentials,'omit');assert.equal(request.redirect,'error');return publicDoc}return networkDoc}
 })
 let p;handlers.install({waitUntil:value=>p=value});await p
 assert.deepEqual([...entries.keys()],[origin+'/offline.html'])
 handlers.activate({waitUntil:value=>p=value});await p;assert.deepEqual(deleted,['lifeos-public-shell-old'])
 const dispatch=request=>{let response;handlers.fetch({request,respondWith:value=>response=value});return response}
 const root={url:origin+'/',method:'GET',mode:'navigate'}
 assert.equal(await dispatch(root),networkDoc)
 assert.equal(entries.size,1)
 online=false
 assert.equal(await dispatch(root),publicDoc)
 const before=fetches
 for(const request of [{url:origin+'/?code=test',method:'GET',mode:'navigate'},{url:origin+'/app.js',method:'GET',mode:'cors'},{url:'https://database.example.invalid/rest/v1/data',method:'GET',mode:'cors'},{url:origin+'/',method:'POST',mode:'navigate'}])assert.equal(dispatch(request),undefined)
 assert.equal(fetches,before)
 assert.equal(entries.size,1)
})
