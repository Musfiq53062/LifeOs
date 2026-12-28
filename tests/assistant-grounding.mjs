import {test} from 'node:test'
import assert from 'node:assert/strict'
import {sources,groundedAnswer,validModelCitations} from '../public/assistant.js'
test('source scoping excludes unknown sensitive fields, file bodies and preferences',()=>{
 const picked=sources([{type:'Note',title:'Meeting',notes:'Meeting Friday',secret:'private',versions:[{data:'secret'}]},{type:'Preferences',title:'Secret'}],'meeting')
 assert.equal(picked.length,1);assert.ok(!picked[0].record.includes('private'));assert.ok(!picked[0].record.includes('secret'))
 assert.match(groundedAnswer(picked,'meeting').text,/\[1\].*Meeting/)
 assert.match(groundedAnswer(picked,'unrelated').text,/Unknown/)
 assert.equal(validModelCitations('Yes [9]',1),false)
 assert.equal(validModelCitations('Fact [1]',1),true)
 assert.equal(validModelCitations('No citation',1),false)
})
