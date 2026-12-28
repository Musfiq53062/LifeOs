import {test} from 'node:test'
import assert from 'node:assert/strict'
import {BACKUP_FORMAT,MAX_BACKUP_BYTES,MAX_ENCRYPTED_FILE_BYTES,encryptBackup,decryptBackup,inspectEncryptedBackup} from '../public/backup-crypto.js'
import {restorePlan} from '../public/backup.js'

const phrase='synthetic long backup passphrase; not a real secret'
const snapshot={
 format:'lifeos-1',exportedAt:'2026-12-01T00:00:00.000Z',
 records:[{type:'Note',title:'Private synthetic record',notes:'বাংলা example',id:'01b28da7-d2ab-4f2d-b4b2-bc1dade1df78'},
  {type:'Document',title:'Synthetic file',id:'b77621ab-efef-43a3-91c8-9c0bfe19c8d7',
   versions:[{name:'sample.txt',date:'2026-12-01',size:1,data:'data:text/plain;base64,YQ=='}]}]
}
let saved
test('authenticated encrypted backup round-trip, non-disclosure and restorable records',async()=>{
 saved=await encryptBackup(snapshot,phrase)
 assert.equal(saved.format,BACKUP_FORMAT)
 assert.equal(saved.version,1)
 assert.equal(saved.kdf.iterations,600000)
 assert.equal(saved.cipher.tagLength,128)
 assert.equal(inspectEncryptedBackup(saved).salt.length,16)
 assert.equal(inspectEncryptedBackup(saved).iv.length,12)
 assert.ok(!JSON.stringify(saved).includes(snapshot.records[0].title))
 assert.ok(!JSON.stringify(saved).includes(snapshot.records[1].versions[0].data))
 assert.ok(!JSON.stringify(saved).includes(phrase))
 const recovered=await decryptBackup(saved,phrase)
 assert.deepEqual(recovered,snapshot)
 const plan=restorePlan(recovered,[])
 assert.equal(plan.count,2)
 assert.equal(plan.items.find(item=>item.attachment).attachment.data,'data:text/plain;base64,YQ==')
 assert.equal(restorePlan(recovered,recovered.records).count,0)
})
test('each export has a new salt and nonce even with the same passphrase and data',async()=>{
 const first=saved||await encryptBackup(snapshot,phrase)
 const second=await encryptBackup(snapshot,phrase)
 assert.notEqual(first.kdf.salt,second.kdf.salt)
 assert.notEqual(first.cipher.iv,second.cipher.iv)
 assert.notEqual(first.data,second.data)
})
test('wrong passphrase, modified ciphertext, changed authenticated header all fail',async()=>{
 const encrypted=saved||await encryptBackup(snapshot,phrase)
 await assert.rejects(decryptBackup(encrypted,'another synthetic passphrase'),/Unable to unlock/)
 const data=(encrypted.data[0]==='A'?'B':'A')+encrypted.data.slice(1)
 await assert.rejects(decryptBackup({...encrypted,data},phrase),/Unable to unlock/)
 const iv=(encrypted.cipher.iv[0]==='A'?'B':'A')+encrypted.cipher.iv.slice(1)
 await assert.rejects(decryptBackup({...encrypted,cipher:{...encrypted.cipher,iv}},phrase),/Unable to unlock/)
})
test('rejects extra fields, downgrade, unbounded resource requests and malformed encoding',async()=>{
 const encrypted=saved||await encryptBackup(snapshot,phrase)
 for(const bad of [
  {...encrypted,version:2},{...encrypted,metadata:'not recognized'},
  {...encrypted,kdf:{...encrypted.kdf,iterations:1}},
  {...encrypted,kdf:{...encrypted.kdf,iterations:1000000000}},
  {...encrypted,cipher:{...encrypted.cipher,tagLength:32}},
  {...encrypted,kdf:{...encrypted.kdf,salt:'not-base64!'}},
  {...encrypted,cipher:{...encrypted.cipher,iv:'AA=='}},
  {...encrypted,kdf:{...encrypted.kdf,salt:'AAAAAAAAAAAAAAAAAAAAAB=='}},
  {...encrypted,data:'A'.repeat(MAX_ENCRYPTED_FILE_BYTES+4)}
 ])assert.throws(()=>inspectEncryptedBackup(bad),/Unsupported|Invalid|too large/)
 await assert.rejects(decryptBackup({...encrypted,data:'!'.repeat(24)},phrase),/Invalid/)
})
test('export rejects weak or excessive passphrases and snapshots outside size limit',async()=>{
 for(const invalid of ['short','a'.repeat(257),null])
  await assert.rejects(encryptBackup(snapshot,invalid),/12 and 256/)
 await assert.rejects(encryptBackup({format:'lifeos-1',records:[{notes:'x'.repeat(MAX_BACKUP_BYTES)}]},phrase),/24 MiB/)
})
test('authenticated content still must be a recognized LifeOS backup',async()=>{
 const envelope=await encryptBackup({format:'arbitrary-file',records:[]},phrase)
 await assert.rejects(decryptBackup(envelope,phrase),/not a valid LifeOS backup/)
})
test('restores validate every record, even skipped copies, and normalize UUID links',()=>{
 const p={type:'Project',title:'Project',id:'aabbccdd-e001-4faa-9220-123456789abc'}
 const t={type:'Task',title:'Task',id:'aabbccdd-e002-4faa-9220-123456789abc',projectId:p.id.toUpperCase()}
 const plan=restorePlan([t,p],[])
 assert.equal(plan.items.find(i=>i.id===t.id).fields.project_id,p.id)
 assert.throws(()=>restorePlan([p,{...p,id:p.id.toUpperCase()}],[]),/duplicate/)
 assert.throws(()=>restorePlan([{...t,date:'2026-02-31'},p],[t]),/Invalid date/)
 assert.throws(()=>restorePlan([{...t,projectId:snapshot.records[0].id},snapshot.records[0]],[]),/projectId/)
 assert.throws(()=>restorePlan([{...p,password:'unapproved field'}],[]),/Unsupported/)
 assert.throws(()=>restorePlan([{...snapshot.records[1],versions:[{...snapshot.records[1].versions[0],size:99}]}],[]),/document version/)
 assert.throws(()=>restorePlan([p],[{...p,type:'Note'}]),/different record type/)
})
