import {fileFormats as formats,validFileVersion} from './validation.js'
import {linkedRecords,extractText,provenance,compareVersions,searchIndex,searchRecords} from './knowledge-search.js'

async function readVersion(file, date) {
  const ext = file.name.split('.').pop().toLowerCase()
  if (!Object.hasOwn(formats, ext)) throw Error('Choose a supported file format.')
  if (!file.size || file.size > 5242880) throw Error('Choose a nonempty file up to 5 MiB.')
  const data = await new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(reader.result)
    reader.onerror = () => reject(Error('Unable to read the selected file.'))
    reader.readAsDataURL(file.slice(0, file.size, formats[ext]))
  })
  const version={name:file.name,date,size:file.size,data}
  if(!validFileVersion(version))throw Error("File contents do not match the selected format or declared size.")
  return version
}

export function validVersion(version) {
  return validFileVersion(version,{requireSize:false})
}

export function preview(version, esc) {
  if (!validVersion(version)) return 'Preview unavailable'
  const {name, data} = version
  const ext = name.split('.').pop().toLowerCase()
  if (formats[ext].startsWith('image/'))
    return `<img style="max-width:100%;max-height:22rem" src="${esc(data)}" alt="${esc(name)}">`
  if (ext === 'txt' || ext === 'md') {
    let text
    try{text=new TextDecoder().decode(Uint8Array.from(atob(data.split(',')[1]), c=>c.charCodeAt(0)))}
    catch{return 'Preview unavailable'}
    return `<pre style="white-space:pre-wrap;max-height:22rem;overflow:auto">${esc(text)}</pre>`
  }
  return 'Download to view this file.'
}

// Markdown subset. Escape before adding markup and never render embedded HTML or URLs.
function markdown(source, esc) {
  return source.split('\n').map(line => {
    const html = esc(line).replace(/\*\*([^*]+)\*\*/g,'<strong>$1</strong>')
      .replace(/`([^`]+)`/g,'<code>$1</code>')
    const heading = html.match(/^(#{1,3}) (.*)$/)
    if (heading) {
      const h = heading[1].length + 1
      return `<h${h}>${heading[2]}</h${h}>`
    }
    return html.replace(/^[-*] /,'• ') + '<br>'
  }).join('')
}

function references(row, id) {
  return row.projectId === id || row.linkedIds?.includes(id)
}

export function editKnowledge(ctx, type, row={}) {
  const {rows, esc, today} = ctx
  const note = type === 'Note'
  const versions = row.versions || []
  const related = rows.filter(r => r.id !== row.id &&
    ['Note','Document','Task','Course','Application','Paper','Event','Project','Assessment','Dataset','Experiment','ProfileItem'].includes(r.type))
  const traversal = row.id ? linkedRecords(rows,row.id) : []
  const links = related.filter(r=>r.type !== 'Project')
  const projects = related.filter(r=>r.type === 'Project')
  const modal = document.createElement('dialog')
  modal.setAttribute('aria-labelledby','knowledge-title')
  modal.style.width = 'min(680px,94vw)'
  modal.innerHTML = `<form class="stack" style="padding:16px;overflow-wrap:anywhere">
    <div class="spread"><h2 id="knowledge-title">${row.id ? 'Edit' : 'New'} ${type.toLowerCase()}</h2>
      <button type="button" data-close>Close</button></div>
    ${traversal.length ? `<details><summary>Related records and backlinks (${traversal.length})</summary><ul>${traversal.map(({row:r,depth})=>`<li><button type="button" data-linked-open="${esc(r.id)}">${esc(r.type)} · ${esc(r.title)}</button> (distance ${depth})</li>`).join('')}</ul></details>`:''}
    <label>Title<input name="title" required maxlength="250" autofocus value="${esc(row.title || '')}"></label>
    ${note ? '' : `<label>${versions.length ? 'Upload next version' : 'File'} · 5 MiB maximum
      <input name="upload" type="file" accept="${Object.keys(formats).map(x=>'.'+x).join(',')}" ${versions.length?'':'required'}></label>
      <small class="muted">PDF, DOCX, XLSX, PPTX, TXT, MD, JPG, PNG, GIF or WebP</small>
      ${versions.length>1?`<div class="row"><label>Compare from<select name="fromVersion">${versions.map(v=>`<option value="${esc(v.version)}">v${esc(v.version)}</option>`).join('')}</select></label><label>Compare to<select name="toVersion">${versions.map(v=>`<option value="${esc(v.version)}">v${esc(v.version)}</option>`).join('')}</select></label><button type="button" data-compare>Compare versions</button></div><pre data-comparison style="white-space:pre-wrap"></pre>`:''}
      ${versions.map(v=>`<details data-version="${esc(v.version)}">
        <summary>v${esc(v.version)} · ${esc(v.name)} · ${esc(v.date)} · ${Math.ceil(v.size/1024)} KiB</summary>
        <div class="stack" data-version-body aria-live="polite"></div>
      </details>`).join('')}`}
    <label>${note?'Markdown':'Notes'}<textarea name="notes" style="min-height:${note?190:80}px">${esc(row.notes||'')}</textarea></label>
    ${note?'<details><summary>Preview</summary><article style="line-height:1.65"></article></details>':''}
    <div class="grid"><label>Folder<input name="folder" value="${esc(row.folder||'')}"></label>
      <label>Tags<input name="tags" placeholder="Separate with commas" value="${esc(row.tags||'')}"></label></div>
    <label>Project<select name="projectId"><option value="">No project</option>
      ${projects.map(p=>`<option value="${esc(p.id)}" ${row.projectId===p.id?'selected':''}>${esc(p.title)}</option>`).join('')}</select></label>
    ${links.length ? `<details><summary>Linked records (${links.filter(r=>references(row,r.id)).length})</summary>
      <div style="max-height:12rem;overflow:auto">${links.map(r=>`<label class="row" style="display:flex;flex-direction:row">
       <input style="width:auto" type="checkbox" name="linked" value="${esc(r.id)}" ${references(row,r.id)?'checked':''}>
       ${esc(r.type)} · ${esc(r.title)}</label>`).join('')}</div></details>` : ''}
    <small role="status" class="muted">${note?'Notes autosave once titled.':''}</small>
    <div class="spread">${row.id?'<button type="button" class="danger" data-delete>Delete</button>':''}
      <button type="submit" class="primary">Save</button></div></form>`
  document.body.append(modal)
  const form = modal.querySelector('form')
  const fields = form.elements
  const status = modal.querySelector('[role=status]')
  // History initially contains metadata only. Load one file body when requested.
  for(const details of modal.querySelectorAll('[data-version]')){
    const body=details.querySelector('[data-version-body]')
    let loading=false,loaded=false
    async function load(){
      if(loaded||loading||!details.open)return
      loading=true
      body.textContent='Loading version…'
      try{
        const version=await ctx.loadVersion(row.id,Number(details.dataset.version))
        if(!validFileVersion(version))throw Error('This file has an invalid format or size.')
        const meta=await provenance(version)
        body.innerHTML=`<small>SHA-256 (computed from loaded bytes): ${esc(meta.sha256)} · ${esc(meta.size)} bytes</small>`+preview(version,esc)+
          `<a download="${esc(version.name)}" href="${esc(version.data)}">Download version ${esc(version.version)}</a>`
        const text=extractText(version)
        if(text!==null){
          const search=document.createElement('input');search.type='search';search.placeholder='Search this loaded text file';search.setAttribute('aria-label','Search loaded text file')
          const matches=document.createElement('pre');matches.style.whiteSpace='pre-wrap'
          search.oninput=()=>{
            const query=search.value.trim().toLowerCase()
            if(!query){matches.textContent='';return}
            const lines=text.split('\n');const found=[]
            lines.forEach((line,i)=>{if(line.toLowerCase().includes(query))found.push((i+1)+': '+line.slice(0,600))})
            matches.textContent=found.length?found.slice(0,50).join('\n')+'\n'+found.length+' matching lines (first 50 shown)':'No matching lines.'
          }
          body.append(search,matches)
        }
        loaded=true
      }catch(error){
        body.textContent=error.message+' '
        const retry=document.createElement('button')
        retry.type='button';retry.textContent='Retry'
        retry.onclick=load;body.append(retry)
      }finally{loading=false}
    }
    details.addEventListener('toggle',load)
  }
  const compare=modal.querySelector('[data-compare]')
  if(compare)compare.onclick=async()=>{
    const out=modal.querySelector('[data-comparison]');compare.disabled=true;out.textContent='Loading selected versions…'
    try{
      const [a,b]=await Promise.all([ctx.loadVersion(row.id,Number(fields.fromVersion.value)),ctx.loadVersion(row.id,Number(fields.toVersion.value))])
      const r=await compareVersions(a,b)
      out.textContent=`v${r.before.version} · ${r.before.sha256}\nv${r.after.version} · ${r.after.sha256}\n${r.identical?'Identical bytes':'Different bytes'}`+
        (r.textChanges?`\nChanged line range begins at ${r.textChanges.startLine}; removed ${r.textChanges.removedCount}, added ${r.textChanges.addedCount} (first 50 each)\n− ${r.textChanges.removed.join('\n− ')}\n+ ${r.textChanges.added.join('\n+ ')}`:'\nText comparison supports UTF-8 TXT and MD only.')
    }catch(e){out.textContent='Comparison unavailable. '+e.message}finally{compare.disabled=false}
  }
  let current = row
  let dirty = !row.id
  let revision = 0, timer, writing
  function paint() {
    if (note) modal.querySelector('article').innerHTML = markdown(fields.notes.value,esc)
  }

  // A slow first insert must finish before later edits can update its assigned ID.
  async function flush() {
    clearTimeout(timer)
    if (writing) return writing
    writing = (async()=>{
      while (dirty) {
        const title = fields.title.value.trim()
        if (!title) throw Error('Add a title to save.')
        const snapshot = revision
        const values = new FormData(form)
        const record = {...current,type,title,date:today,linkedIds:values.getAll('linked')}
        for (const key of ['notes','folder','tags','projectId']) record[key] = values.get(key)
        status.textContent = 'Saving…'
        const file=note?null:fields.upload.files[0]
        if (!note) {
          if (!file && !versions.length&&!current.id) throw Error('Choose a document to upload.')
          if (file) record.attachment = await readVersion(file,today)
        }
        current = await ctx.save(record)
        // A metadata change during upload must not create another file version.
        if(file&&fields.upload.files[0]===file){fields.upload.value='';fields.upload.required=false}
        dirty = revision !== snapshot
        status.textContent = 'Saved'
      }
    })()
    try { await writing } finally { writing = null }
  }

  function error(e) { status.textContent = 'Unsaved changes. ' + e.message }
  form.oninput = event => {
    if (event.target.name === 'linked')
      event.target.closest('details').querySelector('summary').textContent =
        'Linked records ('+form.querySelectorAll('[name=linked]:checked').length+')'
    revision++
    dirty = true
    clearTimeout(timer)
    paint()
    if (!note) return
    status.textContent = 'Unsaved changes'
    timer = setTimeout(()=>flush().catch(error),700)
  }
  if (!note) fields.upload.onchange = () => {
    if (!fields.title.value) fields.title.value = fields.upload.files[0]?.name || ''
    dirty = true
  }
  const warn = e => {
    if (dirty && revision) { e.preventDefault(); e.returnValue = true }
  }
  window.addEventListener('beforeunload',warn)
  modal.onclose = () => {
    window.removeEventListener('beforeunload',warn)
    clearTimeout(timer)
    modal.remove()
  }
  async function finish(action) {
    if (modal.inert) return
    modal.inert = true
    clearTimeout(timer)
    try {
      if (writing) await writing
      if (action==='delete') {
        if (dirty && revision && !confirm('Discard unsaved changes and continue to deletion?')) return
        if(await ctx.remove(current))modal.close()
        return
      }
      if (action==='save' || (dirty && revision && note && fields.title.value.trim())) await flush()
      else if (dirty && revision && !confirm('Discard unsaved changes?')) return
      modal.close()
    } catch (e) {
      error(e)
      if (action==='close' && confirm('Saving failed. Discard unsaved changes?')) modal.close()
    } finally { modal.inert = false }
  }
  form.onsubmit = e => { e.preventDefault(); finish('save') }
  modal.oncancel = e => { e.preventDefault(); finish('close') }
  modal.querySelector('[data-close]').onclick = ()=>finish('close')
  const del = modal.querySelector('[data-delete]')
  for(const b of modal.querySelectorAll('[data-linked-open]'))b.onclick=async()=>{
    const target=rows.find(r=>r.id===b.dataset.linkedOpen)
    if(!target)return
    await finish('close')
    if(!modal.open)ctx.edit(target.type,target)
  }
  if (del) del.onclick = ()=>finish('delete')
  paint()
  modal.showModal()
}

export function render(ctx) {
  const {page,rows,button,esc} = ctx
  const type = page==='Documents'?'Document':'Note'
  const index=searchIndex(rows.filter(r=>r.type===type))
  const entries=searchRecords(index).map(x=>x.row)
  const folders=[...new Set(entries.map(r=>r.folder).filter(Boolean))].sort(),tags=[...new Set(entries.flatMap(r=>String(r.tags||'').split(',').map(t=>t.trim()).filter(Boolean)))].sort()
  return `<div class="stack">
    <section class="panel"><h2>Knowledge vault</h2><p class="muted">Private notes, linked sources and document versions.</p></section>
    <div class="row"><input class="grow" type="search" data-library-filter aria-label="Filter ${page}" placeholder="Find by title, folder, tag or text">
    ${button(type==='Note'?'New note':'Upload',()=>editKnowledge(ctx,type),'primary')}</div>
    <div class="row"><label>Folder<select data-library-folder><option value="">All folders</option>${folders.map(f=>`<option>${esc(f)}</option>`).join('')}</select></label><label>Tag<select data-library-tag><option value="">All tags</option>${tags.map(t=>`<option>${esc(t)}</option>`).join('')}</select></label></div>
    <small class="muted">Private metadata and note search. File bodies are loaded only for selected versions; TXT and MD have safe text previews. PDF and Office files are downloadable, not text-indexed.</small>
    <div class="panel" data-library-list>
    ${entries.map(r=>{
      const linked = rows.filter(t=>references(r,t.id)||references(t,r.id))
      const meta = [r.folder,r.tags,r.date,r.filename].filter(Boolean).join(' · ')
      return `<section data-entry data-folder="${esc(r.folder||'')}" data-tags="${esc(r.tags||'')}" style="padding:14px 0;border-bottom:1px solid var(--line);overflow-wrap:anywhere">
        ${button(r.title,()=>ctx.edit(type,r))}
        <small class="muted">${esc(meta)}</small>
        <p>${esc((r.notes||'').slice(0,140))}</p>
        <span hidden>${esc(r.notes||'')}</span>
        ${linked.map(t=>button(t.type+' · '+t.title,()=>ctx.edit(t.type,t),'pill')).join(' ')}
      </section>`
    }).join('')}
    <div class="empty" ${entries.length?'hidden':''}>${entries.length?'No matches.':type==='Note'?'Write your first note and link it to a project.':'Upload a file to start your library.'}</div>
    </div></div>`
}

if (typeof document !== 'undefined') document.addEventListener('input', e=>{
  if(!e.target.matches('[data-library-filter],[data-library-folder],[data-library-tag]'))return
  const query=document.querySelector('[data-library-filter]').value.trim()
  const folder=document.querySelector('[data-library-folder]').value,tag=document.querySelector('[data-library-tag]').value
  const list=document.querySelector('[data-library-list]')
  const items=[...list.querySelectorAll('[data-entry]')].map((element,id)=>({id:String(id),type:'Library',title:element.querySelector('button')?.textContent||'',notes:element.textContent,folder:element.dataset.folder,tags:element.dataset.tags,element}))
  const matches=new Set(searchRecords(searchIndex(items),{query,folder,tag}).map(x=>x.row.id))
  for(const r of items)r.element.hidden=!matches.has(r.id)
  list.querySelector('.empty').hidden=Boolean(list.querySelector('[data-entry]:not([hidden])'))
})
