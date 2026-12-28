// Small deterministic OOXML package writer for editable, single-column ATS drafts.
// ZIP uses STORED entries and CRC-32; no external dependencies or network calls.
const textEncoder=new TextEncoder()
const escapeXml=s=>String(s).replace(/[\x00-\x08\x0b\x0c\x0e-\x1f]/g,'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;').replaceAll("'",'&apos;')
const table=Uint32Array.from({length:256},(_,i)=>{let c=i;for(let k=0;k<8;k++)c=c&1?0xedb88320^(c>>>1):c>>>1;return c>>>0})
function crc(bytes){let c=0xffffffff;for(const b of bytes)c=table[(c^b)&255]^(c>>>8);return (c^0xffffffff)>>>0}
function header(length,values){const a=new Uint8Array(length),v=new DataView(a.buffer);for(const [offset,size,value] of values)size===2?v.setUint16(offset,value,true):v.setUint32(offset,value,true);return a}
function concat(parts){const result=new Uint8Array(parts.reduce((a,b)=>a+b.length,0));let off=0;for(const p of parts){result.set(p,off);off+=p.length}return result}
function storedZip(files){const local=[],central=[];let offset=0
 for(const [name,content] of Object.entries(files)){const path=textEncoder.encode(name),data=textEncoder.encode(content),sum=crc(data)
  const l=header(30,[[0,4,0x04034b50],[4,2,20],[6,2,0x0800],[12,2,33],[14,4,sum],[18,4,data.length],[22,4,data.length],[26,2,path.length]])
  const c=header(46,[[0,4,0x02014b50],[4,2,20],[6,2,20],[8,2,0x0800],[14,2,33],[16,4,sum],[20,4,data.length],[24,4,data.length],[28,2,path.length],[42,4,offset]])
  local.push(l,path,data);central.push(c,path);offset+=l.length+path.length+data.length
 }
 const directory=concat(central),n=Object.keys(files).length
 return concat([...local,directory,header(22,[[0,4,0x06054b50],[8,2,n],[10,2,n],[12,4,directory.length],[16,4,offset]])])}
export function cvDocx(text){
 if(typeof text!=='string'||!text.trim()||text.length>100000)throw Error('Choose a reviewed CV containing up to 100,000 characters.')
 const paragraphs=text.split(/\r?\n/).map((line,i)=>{const heading=i===0||/^[A-Z][A-Z &/]{2,}$/.test(line.trim());return '<w:p><w:pPr><w:spacing w:after="100"/></w:pPr><w:r><w:rPr><w:rFonts w:ascii="Calibri" w:hAnsi="Calibri"/>'+(heading?'<w:b/>':'')+'<w:sz w:val="'+(i===0?'32':heading?'24':'22')+'"/></w:rPr><w:t xml:space="preserve">'+escapeXml(line)+'</w:t></w:r></w:p>'}).join('')
 const ns='http://schemas.openxmlformats.org/wordprocessingml/2006/main'
 return storedZip({'[Content_Types].xml':'<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>','_rels/.rels':'<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>','word/document.xml':'<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:document xmlns:w="'+ns+'"><w:body>'+paragraphs+'<w:sectPr><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="900" w:right="900" w:bottom="900" w:left="900"/></w:sectPr></w:body></w:document>'})
}
