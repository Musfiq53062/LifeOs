const formats = {
  pdf:'application/pdf', txt:'text/plain', md:'text/markdown',
  png:'image/png', jpg:'image/jpeg', jpeg:'image/jpeg', webp:'image/webp', gif:'image/gif',
  docx:'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  xlsx:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  pptx:'application/vnd.openxmlformats-officedocument.presentationml.presentation'
}

async function readVersion(file, date) {
  const ext = file.name.split('.').pop().toLowerCase()
  if (!Object.hasOwn(formats, ext)) throw Error('Choose a supported file format.')
  if (!file.size || file.size > 1048576) throw Error('Choose a nonempty file up to 1 MiB.')
  const data = await new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(reader.result)
    reader.onerror = () => reject(Error('Unable to read the selected file.'))
    reader.readAsDataURL(file.slice(0, file.size, formats[ext]))
  })
  return {name:file.name, date, size:file.size, data}
}

function validVersion({name, data}) {
  const ext = name.split('.').pop().toLowerCase()
  return Object.hasOwn(formats, ext) && data.startsWith('data:'+formats[ext]+';base64,') &&
    /^data:[a-z0-9.+/-]+;base64,[a-z0-9+/]+=*$/i.test(data)
}

function preview(version, esc) {
  const {name, data} = version
  const ext = name.split('.').pop().toLowerCase()
  if (!validVersion(version))
    return 'Preview unavailable'
  if (formats[ext].startsWith('image/'))
    return `<img style="max-width:100%;max-height:22rem" src="${esc(data)}" alt="${esc(name)}">`
  if (ext === 'txt' || ext === 'md') {
    const text = new TextDecoder().decode(Uint8Array.from(atob(data.split(',')[1]), c=>c.charCodeAt(0)))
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
    ['Note','Document','Task','Course','Application','Paper','Event','Project'].includes(r.type))
  const backlinks = row.id ? related.filter(r => references(r, row.id)) : []
  const links = related.filter(r=>r.type !== 'Project')
  const projects = related.filter(r=>r.type === 'Project')
  const modal = document.createElement('dialog')
  modal.setAttribute('aria-labelledby','knowledge-title')
  modal.style.width = 'min(680px,94vw)'
  modal.innerHTML = `<form class="stack" style="padding:16px;overflow-wrap:anywhere">
    <div class="spread"><h2 id="knowledge-title">${row.id ? 'Edit' : 'New'} ${type.toLowerCase()}</h2>
      <button type="button" data-close>Close</button></div>
    <label>Title<input name="title" required maxlength="250" autofocus value="${esc(row.title || '')}"></label>
    ${note ? '' : `<label>${versions.length ? 'Upload next version' : 'File'} · 1 MiB maximum
      <input name="upload" type="file" accept="${Object.keys(formats).map(x=>'.'+x).join(',')}" ${versions.length?'':'required'}></label>
      <small class="muted">PDF, DOCX, XLSX, PPTX, TXT, MD, JPG, PNG, GIF or WebP</small>
      ${versions.map((v,i)=>`<details>
        <summary>v${versions.length-i} · ${esc(v.name)} · ${esc(v.date)} · ${Math.ceil(v.size/1024)} KiB</summary>
        <div class="stack">${preview(v,esc)}
        <a download="${esc(v.name)}" href="${esc(validVersion(v) ? v.data : '')}">Download version ${versions.length-i}</a></div>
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
        if (!note) {
          const file = fields.upload.files[0]
          if (!file && !versions.length) throw Error('Choose a document to upload.')
          record.versions = file ? [await readVersion(file,today), ...versions] : versions
        }
        current = await ctx.save(record)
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
        modal.close()
        return ctx.remove(current)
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
  if (del) del.onclick = ()=>finish('delete')
  paint()
  modal.showModal()
}

export function render(ctx) {
  const {page,rows,button,esc} = ctx
  const type = page==='Documents'?'Document':'Note'
  const entries = rows.filter(r=>r.type===type).sort((a,b)=>(b.date||'').localeCompare(a.date||''))
  return `<div class="stack">
    <div class="row"><input class="grow" type="search" data-library-filter aria-label="Filter ${page}" placeholder="Find by title, folder, tag or text">
    ${button(type==='Note'?'New note':'Upload',()=>editKnowledge(ctx,type),'primary')}</div>
    <div class="panel" data-library-list>
    ${entries.map(r=>{
      const linked = rows.filter(t=>references(r,t.id)||references(t,r.id))
      const meta = [r.folder,r.tags,r.date,r.versions?.[0]?.name].filter(Boolean).join(' · ')
      return `<section data-entry style="padding:14px 0;border-bottom:1px solid var(--line);overflow-wrap:anywhere">
        ${button(r.title,()=>editKnowledge(ctx,type,r))}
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
  if (!e.target.matches('[data-library-filter]')) return
  const query = e.target.value.trim().toLowerCase()
  const list = document.querySelector('[data-library-list]')
  for (const element of list.querySelectorAll('[data-entry]'))
    element.hidden = !element.textContent.toLowerCase().includes(query)
  list.querySelector('.empty').hidden = Boolean(list.querySelector('[data-entry]:not([hidden])'))
})
