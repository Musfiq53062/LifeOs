import test from 'node:test'
import assert from 'node:assert/strict'
import {render,isResearchNote} from '../public/research.js'
import {makeResearchNote} from '../public/research-model.js'
const id=n=>`12345678-1234-4234-8234-${String(n).padStart(12,'0')}`
const esc=v=>String(v??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;').replaceAll("'","&#39;")
function harness(rows=[]){
 const actions=new Map()
 const ctx={rows,esc,button(name,fn){actions.set(name,fn);return `<button>${esc(name)}</button>`},refresh(){},edit(){},toast(){}}
 return {ctx,actions,render:()=>render(ctx),open(view){actions.get(view)();return render(ctx)}}
}
test('research navigation renders all ten areas with real empty states',()=>{
 const ui=harness(),html=ui.render()
 assert.match(html,/Research Mission Control/)
 assert.match(html,/Accepted papers<\/span><div class="metric research-figure">00/)
 for(const name of ['Paper Manager','Dataset Registry','Literature Library','Research Planner','Experiment Tracker','Results Manager','Manuscript Manager','Evidence Registry','Research Analytics']){
  const section=ui.open(name)
  assert.match(section,new RegExp(name))
  assert.doesNotMatch(section,/undefined|NaN/)
 }
 ui.open('Dashboard')
})
test('dashboard separates confirmed and working inventories and escapes source titles',()=>{
 const paper={id:id(1),type:'Paper',title:'Confirmed <script>alert(1)</script>',status:'Accepted',venue:'Venue'}
 const working={id:id(2),type:'Paper',title:'Other accepted paper',status:'Accepted',venue:'Venue'}
 const evidence=makeResearchNote({kind:'Evidence',title:'Acceptance evidence',fields:{status:'Accepted',sourceType:'Owner confirmation',confirmedOn:'2026-12-29',titleSnapshot:paper.title,authorship:'First author',venue:paper.venue},linkedIds:[paper.id]},id(3),[paper,working])
 assert.ok(isResearchNote(evidence))
 const ui=harness([paper,working,evidence]),html=ui.render()
 assert.match(html,/Accepted papers<\/span><div class="metric research-figure">01/)
 assert.match(html,/Working \/ unverified paper records<\/span><h3>1/)
 assert.match(html,/Owner-confirmed \(not independently verified\)/)
 assert.match(html,/Confirmed &lt;script&gt;/)
 assert.doesNotMatch(html,/<script>/)
 assert.match(html,/Other accepted paper/)
 assert.match(html,/\+ Add paper/)
 assert.match(html,/Export references/)
 const manager=ui.open('Paper Manager')
 assert.match(manager,/Working \/ unverified/)
 assert.match(manager,/Confirmed inventory/)
 const registry=ui.open('Evidence Registry')
 assert.match(registry,/Acceptance evidence/)
 ui.open('Dashboard')
})
