import {test} from 'node:test'
import assert from 'node:assert/strict'
import {sources} from '../public/assistant.js'
test('retrieval excludes attachments and preferences and ranks keyword matches',()=>{
 const found=sources([{type:'Preferences'},{type:'Task',title:'Walk'},{type:'Document',title:'Study plan',versions:[{data:'private'}]}],'study')
 assert.equal(found.length,2)
 assert.equal(found[0].row.title,'Study plan')
 assert.ok(!found[0].record.includes('private'))
})
