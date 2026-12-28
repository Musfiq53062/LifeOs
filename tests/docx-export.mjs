import test from 'node:test'
import assert from 'node:assert/strict'
import {cvDocx} from '../public/docx-export.js'
test('ATS DOCX is a deterministic editable OpenXML archive with escaped source text',()=>{
 const text='Example Candidate\nPROJECTS\nResearch & validation <reviewed>\nবাংলা'
 const bytes=cvDocx(text),v=new DataView(bytes.buffer),s=new TextDecoder().decode(bytes)
 assert.equal(v.getUint32(0,true),0x04034b50)
 assert.equal(v.getUint32(bytes.length-22,true),0x06054b50)
 assert.equal(v.getUint16(bytes.length-12,true),3)
 assert.match(s,/word\/document\.xml/);assert.match(s,/Research &amp; validation &lt;reviewed&gt;/);assert.match(s,/বাংলা/)
 assert.deepEqual(bytes,cvDocx(text));assert.throws(()=>cvDocx(''))
})
