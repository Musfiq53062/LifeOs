import {test} from 'node:test'
import assert from 'node:assert/strict'
import {renderAcademicCareer} from '../public/academic-career.js'
const esc=v=>String(v??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;')
const ctx={page:'Academics',rows:[],settings:{},today:'2026-12-29',esc,button:label=>esc(label),edit(){},refresh(){}}
test('academic and career dashboards preserve existing base actions, with separate confirmed evidence labels',()=>{
 const academics=renderAcademicCareer(ctx)
 assert.match(academics,/Confirmed transcript/)
 assert.match(academics,/not an official transcript CGPA/)
 assert.match(academics,/\+ Add course/)
 assert.match(academics,/\+ Add assessment/)
 const career=renderAcademicCareer({...ctx,page:'Career'})
 assert.match(career,/No application is sent automatically/)
 assert.match(career,/\+ Add application/)
 assert.match(career,/Build a CV/)
 assert.match(career,/\+ Add cv claim/i)
})
