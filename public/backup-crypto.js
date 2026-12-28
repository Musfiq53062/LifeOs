// Versioned, browser-local encrypted backups. No passphrases/keys leave this module.
export const MAX_BACKUP_BYTES=24*1024*1024
export const MAX_ENCRYPTED_FILE_BYTES=Math.ceil((MAX_BACKUP_BYTES+16)/3)*4+1024
export const BACKUP_FORMAT='lifeos-encrypted-backup'
const VERSION=1,ITERATIONS=600000,TAG_LENGTH=128
const utf8=new TextEncoder()
const strictUtf8=new TextDecoder('utf-8',{fatal:true})
const isObject=v=>v!==null&&typeof v==='object'&&!Array.isArray(v)
function exactKeys(value,keys){
 return isObject(value)&&Object.keys(value).length===keys.length&&keys.every(k=>Object.hasOwn(value,k))
}
function api(){
 const c=globalThis.crypto
 if(!c?.subtle||!c.getRandomValues)throw Error('Secure backup encryption is unavailable in this browser. Use LifeOS over HTTPS.')
 return c
}
function passphraseBytes(passphrase){
 if(typeof passphrase!=='string'||passphrase.length<12||passphrase.length>256)
  throw Error('Use a backup passphrase between 12 and 256 characters.')
 return utf8.encode(passphrase)
}
function base64(bytes){
 if(typeof bytes.toBase64==='function')return bytes.toBase64()
 const chunks=[]
 for(let i=0;i<bytes.length;i+=32768)chunks.push(String.fromCharCode(...bytes.subarray(i,i+32768)))
 return btoa(chunks.join(''))
}
function bytesFromBase64(text,min,max){
 // Bound encoded length before regex, decoding, and expensive key derivation.
 if(typeof text!=='string'||text.length>Math.ceil(max/3)*4||text.length<4||
  text.length%4!==0||!/^[A-Za-z0-9+/]+={0,2}$/.test(text))throw Error('Invalid encrypted backup data.')
 let bytes
 try{bytes=Uint8Array.from(atob(text),c=>c.charCodeAt(0))}
 catch{throw Error('Invalid encrypted backup data.')}
 if(bytes.length<min||bytes.length>max||base64(bytes)!==text)throw Error('Invalid encrypted backup data.')
 return bytes
}
function metadata(salt,iv){
 return {
  format:BACKUP_FORMAT,version:VERSION,
  kdf:{name:'PBKDF2',hash:'SHA-256',iterations:ITERATIONS,salt},
  cipher:{name:'AES-GCM',iv,tagLength:TAG_LENGTH}
 }
}
function aad(header){
 return utf8.encode(JSON.stringify([header.format,header.version,header.kdf.name,header.kdf.hash,
  header.kdf.iterations,header.kdf.salt,header.cipher.name,header.cipher.iv,header.cipher.tagLength]))
}
async function derive(c,passphrase,salt,usage){
 const bytes=passphraseBytes(passphrase)
 try{
  const material=await c.subtle.importKey('raw',bytes,{name:'PBKDF2'},false,['deriveKey'])
  return await c.subtle.deriveKey({name:'PBKDF2',hash:'SHA-256',salt,iterations:ITERATIONS},
   material,{name:'AES-GCM',length:256},false,[usage])
 }finally{bytes.fill(0)}
}
export function inspectEncryptedBackup(envelope){
 if(!exactKeys(envelope,['format','version','kdf','cipher','data'])||envelope.format!==BACKUP_FORMAT||
    envelope.version!==VERSION)
  throw Error('Unsupported encrypted backup format or version.')
 const {kdf,cipher}=envelope
 if(!exactKeys(kdf,['name','hash','iterations','salt'])||kdf.name!=='PBKDF2'||kdf.hash!=='SHA-256'||kdf.iterations!==ITERATIONS||
    !exactKeys(cipher,['name','iv','tagLength'])||cipher.name!=='AES-GCM'||cipher.tagLength!==TAG_LENGTH)
  throw Error('Unsupported encrypted backup parameters.')
 if(typeof envelope.data!=='string'||envelope.data.length>Math.ceil((MAX_BACKUP_BYTES+16)/3)*4||
    envelope.data.length<24||envelope.data.length%4!==0)
  throw Error('Encrypted backup is invalid or too large.')
 const salt=bytesFromBase64(kdf.salt,16,16),iv=bytesFromBase64(cipher.iv,12,12)
 return {salt,iv}
}
export async function encryptBackup(snapshot,passphrase){
 const c=api()
 // JSON serialization occurs only locally; plaintext never becomes a download.
 const plaintext=utf8.encode(JSON.stringify(snapshot))
 if(!plaintext.length||plaintext.length>MAX_BACKUP_BYTES)throw Error('Backup exceeds the 24 MiB restore limit.')
 try{
  const salt=c.getRandomValues(new Uint8Array(16)),iv=c.getRandomValues(new Uint8Array(12))
  const header=metadata(base64(salt),base64(iv))
  const key=await derive(c,passphrase,salt,'encrypt')
  const result=await c.subtle.encrypt({name:'AES-GCM',iv,tagLength:TAG_LENGTH,additionalData:aad(header)},key,plaintext)
  return {...header,data:base64(new Uint8Array(result))}
 }finally{plaintext.fill(0)}
}
export async function decryptBackup(envelope,passphrase){
 const {salt,iv}=inspectEncryptedBackup(envelope)
 const ciphertext=bytesFromBase64(envelope.data,17,MAX_BACKUP_BYTES+16)
 const c=api()
 const key=await derive(c,passphrase,salt,'decrypt')
 let result
 try{
  result=new Uint8Array(await c.subtle.decrypt({
    name:'AES-GCM',iv,tagLength:TAG_LENGTH,additionalData:aad(envelope)
   },key,ciphertext))
 }catch{throw Error('Unable to unlock backup. The passphrase may be incorrect or the backup damaged.')}
 try{
  if(result.length>MAX_BACKUP_BYTES)throw Error()
  const payload=JSON.parse(strictUtf8.decode(result))
  if(!payload||payload.format!=='lifeos-1'||!Array.isArray(payload.records))
   throw Error()
  return payload
 }catch{throw Error('The decrypted backup is not a valid LifeOS backup.')}
 finally{result.fill(0)}
}
