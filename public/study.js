import {safeURL} from './validation.js'
import {scholarshipPanel,resumeDialog,printText} from './portfolio.js'
const groups = {
  Academics: ['Course', 'Assessment'],
  Research: ['Paper', 'Experiment', 'Dataset'],
  Career: ['Application', 'ProfileItem']
}

export const studyPages = Object.fromEntries(
  Object.entries(groups).flatMap(([page, types]) => types.map(type => [type, page]))
)

const labels = {
  Course: 'course', Assessment: 'assessment', Paper: 'paper', Experiment: 'experiment',
  Dataset: 'dataset', Application: 'application', ProfileItem: 'profile item'
}

const filled = value => value !== '' && value != null

// A conversion between different grading scales is institution-specific.
export function academicSummary(courses) {
  const graded = courses.filter(c => filled(c.points) && Number(c.credits) > 0)
  const scales = new Set(graded.map(c => Number(c.scale)))
  const total = list => list.reduce((n, c) => n + Number(c.credits), 0)
  const gradedCredits = total(graded)
  const scale = scales.size === 1 ? [...scales][0] : null
  const points = graded.reduce((n, c) => n + Number(c.credits) * Number(c.points), 0)
  return { cgpa: scale && gradedCredits ? points / gradedCredits : null,
    credits: total(courses), gradedCredits, scale }
}

const field = (key, label, type = 'text', extra = {}) => ({ key, label, type, ...extra })
const choice = (key, label, options) => field(key, label, 'select', { options })
const status = (...values) => choice('status', 'Status', values)
const date = label => field('date', label, 'date')
const url = field('url', 'Source URL', 'url')
const tags = field('tags', 'Tags')
const link = (rows, type, key, label) =>
  choice(key, label, [['', 'None'], ...rows.filter(r => r.type === type).map(r => [r.id, r.title])])

function fields(rows, type) {
  const details = {
    Course: [
      field('credits', 'Credits', 'number', { required: true, min: 0, step: '0.01' }),
      field('points', 'Grade points • blank if ungraded', 'number', { min: 0, step: '0.001' }),
      field('scale', 'Maximum grade points', 'number', { required: true, min: 0.01, step: '0.01' }),
      field('semester', 'Semester'), field('schedule', 'Class schedule'),
      field('institution', 'Institution'), field('program', 'Degree and program')
    ],
    Assessment: [
      link(rows, 'Course', 'courseId', 'Course'),
      choice('kind', 'Assessment type', ['Assignment', 'Quiz', 'Exam', 'Lab', 'Other']),
      date('Due date'), status('Upcoming', 'Submitted', 'Graded'), field('grade', 'Result')
    ],
    Paper: [
      field('authors', 'Authors • separate with “and”'), field('doi', 'DOI'),
      field('venue', 'Journal or conference'), field('year', 'Year', 'number', { min: 1000, max: 9999 }),
      choice('entry', 'Reference type', ['article', 'inproceedings', 'book', 'misc']),
      status('Reading', 'Reviewed', 'Idea', 'Draft', 'Submitted', 'Accepted', 'Published', 'Rejected'),
      date('Submission deadline'), field('abstract', 'Abstract', 'textarea'), tags,
      field('team', 'Supervisor and collaborators'), url
    ],
    Dataset: [field('version', 'Version'), field('license', 'License'), url, tags],
    Experiment: [
      link(rows, 'Dataset', 'datasetId', 'Dataset'), date('Experiment date'),
      field('hypothesis', 'Question or hypothesis'), field('method', 'Reproduction steps', 'textarea'),
      field('results', 'Results', 'textarea'), url
    ],
    Application: [
      field('organization', 'Organization', 'text', { required: true }),
      status('Saved', 'Applied', 'Interview', 'Offer', 'Accepted', 'Rejected', 'Withdrawn'),
      date('Application deadline'), field('interview', 'Interview date', 'date'),
      field('followup', 'Follow-up date', 'date'), url
    ],
    ProfileItem: [
      choice('kind', 'Category', ['CV version', 'Skill', 'Achievement', 'Certification', 'Goal', 'Portfolio']),
      field('version', 'Version or level'), url, tags
    ]
  }
  return [...details[type], link(rows, 'Project', 'projectId', 'Project')]
}

export function safeSource(value){
  return safeURL(value)?new URL(value).href:''
}
export function validateStudy(row, rows) {
  if(row.url&&!safeSource(row.url))return 'Use a public HTTP or HTTPS address without embedded credentials.'
  if(row.type==='Dataset'&&row.url&&rows.some(r=>r.type==='Dataset'&&r.id!==row.id&&
      safeSource(r.url)===safeSource(row.url)&&String(r.version||'').trim()===String(row.version||'').trim()&&
      r.title.trim().toLowerCase()===row.title.trim().toLowerCase()))return 'This dataset version is already saved.'
  if (row.type === 'Course' && Number(row.points) > Number(row.scale))
    return 'Grade points exceed the selected scale.'
  if (row.type === 'Paper' && row.doi) {
    if (!/^10\.\d{4,9}\/\S+$/i.test(row.doi))
      return 'Enter a DOI beginning with 10. without the web address.'
    if (rows.some(r => r.type === 'Paper' && r.id !== row.id && r.doi?.toLowerCase() === row.doi.toLowerCase()))
      return 'This DOI is already in your library.'
  }
}

export function editStudy(ctx, type, row = {}) {
  const defaults = type === 'Course' ? { scale: 4 } : {}
  ctx.form(type, { ...defaults, ...row }, fields(ctx.rows, type), {
    validate: data => validateStudy({ ...data, type }, ctx.rows)
  })
}

const bibEscape = text => String(text).replace(/[\\{}%$&#_]/g, c => c === '\\' ? '\\textbackslash{}' : '\\' + c)
export function bibtex(paper) {
  const entry = ['article', 'inproceedings', 'book', 'misc'].includes(paper.entry) ? paper.entry : 'misc'
  const key = 'ref' + String(paper.id).replace(/[^a-z0-9]/ig, '')
  const venueKey = entry === 'article' ? 'journal' : entry === 'inproceedings' ? 'booktitle' : 'note'
  const data = { title: paper.title, author: paper.authors, year: paper.year,
    [venueKey]: paper.venue, doi: paper.doi, url: paper.url }
  const body = Object.entries(data).filter(([, value]) => filled(value))
    .map(([k, value]) => '  ' + k + ' = {' + bibEscape(value) + '}').join(',\n')
  return '@' + entry + '{' + key + ',\n' + body + '\n}'
}

// Parse a single entry into a reviewable draft. No macro evaluation or automatic saves.
export function readBib(source) {
  const input = source.trim()
  const start = /^@(article|inproceedings|book|misc)\s*\{[^,{}]+,/i.exec(input)
  if (!start) return null
  const draft = { entry: start[1].toLowerCase() }
  const keys = { author: 'authors', title: 'title', journal: 'venue', booktitle: 'venue',
    doi: 'doi', year: 'year', url: 'url', abstract: 'abstract' }
  let i = start[0].length
  while (i < input.length) {
    if (/^\s*}\s*$/.test(input.slice(i))) return draft.title ? draft : null
    const token = /^\s*(\w+)\s*=\s*([{"]|\d+)/.exec(input.slice(i))
    if (!token) return null
    i += token[0].length
    const key = token[1].toLowerCase()
    let value = token[2]
    if (value === '{' || value === '"') {
      const quoted = value === '"'
      let depth = 1
      const begin = i
      while (i < input.length && depth) {
        const c = input[i++]
        if (c === '\\') i++
        else if (quoted && c === '"') depth--
        else if (!quoted && c === '{') depth++
        else if (!quoted && c === '}') depth--
      }
      if (depth) return null
      value = input.slice(begin, i - 1).replace(/\\([{}%$&#_])/g, '$1')
    }
    if (Object.hasOwn(keys, key)) draft[keys[key]] = value
    const separator = /^\s*,?/.exec(input.slice(i))
    i += separator[0].length
  }
  return null
}

function exportBib(papers) {
  const a = document.createElement('a')
  a.href = URL.createObjectURL(new Blob([papers.map(bibtex).join('\n\n')], {type:'text/plain'}))
  a.download = 'references.bib'
  a.click()
  setTimeout(() => URL.revokeObjectURL(a.href), 1000)
}

function importBib(ctx) {
  const input = window.prompt('Paste one BibTeX entry to review its metadata before saving.')
  if (!input) return
  const draft = readBib(input)
  if (draft) editStudy(ctx, 'Paper', draft)
  else ctx.toast('Use one article, inproceedings, book or misc entry with a title.')
}

function academicHeader(courses) {
  const { cgpa, scale, credits, gradedCredits } = academicSummary(courses)
  const value = cgpa === null ? '—' : cgpa.toFixed(2) + ' / ' + scale
  const note = !scale && gradedCredits
    ? 'Courses use different grading scales. A combined CGPA is unavailable.'
    : 'Credit-weighted average of all graded courses, including zero grades.'
  return `<section class="panel">
    <div class="grid">
      <div><span class="muted">CGPA</span><h2>${value}</h2></div>
      <div><span class="muted">Graded credits</span><h2>${+gradedCredits.toFixed(2)} of ${+credits.toFixed(2)}</h2></div>
    </div><small class="muted">${note}</small></section>`
}

function record(ctx, row, byId) {
  const { button, esc, edit } = ctx
  const details = [row.kind || labels[row.type], row.organization, row.authors,
    row.venue, row.year, row.semester, row.schedule, row.grade, row.version,
    byId.get(row.courseId)?.title, byId.get(row.datasetId)?.title,
    byId.get(row.projectId)?.title, row.date, row.license,
    row.interview&&'Interview '+row.interview,row.followup&&'Follow up '+row.followup]
  if (row.type === 'Course') {
    details.push(row.credits + ' credits')
    if (filled(row.points)) details.push(row.points + ' / ' + row.scale)
  }
  const actions = [button('Edit', () => editStudy(ctx, row.type, row))]
  const source=safeSource(row.url)
  if(source)actions.push(`<a class="source" href="${esc(source)}" target="_blank" rel="noopener noreferrer">Source ↗</a>`)
  if (row.type === 'Paper') {
    actions.push(button('BibTeX', () => exportBib([row])))
    if (row.doi) actions.push(`<a href="https://doi.org/${encodeURIComponent(row.doi).replace(/%2F/g,'/')}" target="_blank" rel="noopener noreferrer">Check DOI</a>`)
  }
  if (row.type === 'Application') {
    const suffix = row.organization + ' · ' + row.title
    actions.push(button('Schedule interview', () => edit('Event', {
      title: 'Interview · ' + suffix, date: row.interview || ctx.today,
      projectId: row.projectId, applicationId: row.id
    })))
    actions.push(button('Add follow-up', () => edit('Task', {
      title: 'Follow up · ' + suffix, date: row.followup || ctx.today,
      projectId: row.projectId, applicationId: row.id
    })))
  }
  return `<div class="item" data-study-row="${esc(row.id)}">
    <div class="grow" style="min-width:0;overflow-wrap:anywhere">
      <strong>${esc(row.title)}</strong>
      <div class="muted">${esc(details.filter(filled).join(' · '))}</div>
      ${row.tags?'<small>'+esc(row.tags)+'</small>':''}
      ${row.notes||row.abstract?'<details class="study-notes"><summary>Read details</summary><p>'+esc([row.abstract,row.notes].filter(Boolean).join('\n\n'))+'</p></details>':''}
    </div>
    ${row.kind==='CV version'&&row.notes?button('Print CV',()=>printText(row.notes)):''}
    ${row.status ? '<span class="pill">' + esc(row.status) + '</span>' : ''}
    <div class="row" style="flex-wrap:wrap">${actions.join('')}</div>
  </div>`
}

const selected = {}
const searches={}
export function matchesStudy(row,query,status=''){
  if(status&&row.status!==status)return false
  const text=[row.title,row.notes,row.abstract,row.organization,row.authors,row.doi,row.tags,row.category,
    row.venue,row.year,row.team,row.url,row.status,row.kind,row.semester,row.institution,row.version,row.license,
    row.method,row.hypothesis,row.results,row.program,row.date,row.interview,row.followup].join(' ').toLowerCase().normalize()
  return query.trim().toLowerCase().normalize().split(/\s+/).every(t=>text.includes(t))
}
export function bindFilters(ctx){
  const filter=document.querySelector('[data-study-search]')
  if(!filter)return
  const {page,rows}=ctx
  const byId=new Map(rows.map(r=>[r.id,r]))
  const elements=[...document.querySelectorAll('[data-study-row]')]
  const status=document.querySelector('[data-study-status]')
  const counter=document.querySelector('[data-study-count]')
  const reset=document.querySelector('[data-study-reset]')
  function update(){
    const state=searches[filter.dataset.studySearch||page]={q:filter.value,status:status?.value||''}
    let count=0
    for(const node of elements){
      node.hidden=!matchesStudy(byId.get(node.dataset.studyRow),state.q,state.status)
      if(!node.hidden)count++
    }
    reset.hidden=!state.q&&!state.status
    counter.textContent=reset.hidden?'':count?count+' of '+elements.length+' shown':'No matches. Try a different search or status.'
  }
  filter.oninput=update
  if(status)status.onchange=update
  reset.onclick=()=>{filter.value='';if(status)status.value='';update();filter.focus()}
  update()
}
export function filters(ctx,visible,key=ctx.page){
  if(!visible.length)return ''
  const state=searches[key]||{}
  const statuses=[...new Set(visible.map(r=>r.status).filter(Boolean))].sort()
  return `<div class="filter-bar">
    <input data-study-search="${ctx.esc(key)}" type="search" aria-label="Search ${ctx.page}" placeholder="${ctx.page==='Research'?'Title, author, DOI or tag':'Search these records'}" value="${ctx.esc(state.q||'')}">
    ${statuses.length?'<select aria-label="Filter by status" data-study-status><option value="">All statuses</option>'+statuses.map(s=>'<option '+(s===state.status?'selected':'')+'>'+ctx.esc(s)+'</option>').join('')+'</select>':''}
    <button type="button" data-study-reset hidden>Clear filters</button>
  </div><div class="small muted" role="status" data-study-count></div>`
}
const introductions = {
  Academics: ['Track your courses and assessments', 'Add a course with its credits and grade scale. Leave grade points blank until results arrive.'],
  Career: ['Keep your applications together', 'Save a role and its deadline, then schedule an interview or follow-up from the application.'],
  Research: ['Build your reading list', 'Add a paper or import one BibTeX entry. Review source metadata before citing it.']
}

export function render(ctx) {
  const { rows, page, button, refresh } = ctx
  const types = groups[page]
  const byId = new Map(rows.map(r => [r.id, r]))
  const all = rows.filter(r => types.includes(r.type))
  const papers = all.filter(r => r.type === 'Paper')
  const actions = types.map((type, i) => button('+ Add ' + labels[type],
    () => { selected[page] = ''; delete searches[page]; editStudy(ctx, type) }, i ? '' : 'primary'))
  if(page==='Career')actions.push(button('Build a CV',()=>resumeDialog(ctx)))
  if (page === 'Research') {
    actions.push(button('Import BibTeX', () => importBib(ctx)))
    if (papers.length) actions.push(button('Export references', () => exportBib(papers)))
  }
  const filter = selected[page] || ''
  const tabs = ['', ...types].map(type => {
    const count = type ? all.filter(r => r.type === type).length : all.length
    const label = type === 'ProfileItem' ? 'Profile' : type ? type + 's' : 'All'
    return button(label + ' · ' + count, () => {
      selected[page] = type
      delete searches[page]
      refresh()
    }, type === filter ? 'primary' : '')
  })
  const visible=all.filter(r=>!filter||r.type===filter)
  const list = visible.sort((a, b) => (a.date || '~').localeCompare(b.date || '~') || a.title.localeCompare(b.title))
    .map(r => record(ctx, r, byId)).join('')
  const [heading, hint] = introductions[page]
  const header = page === 'Academics' ? academicHeader(all.filter(r => r.type === 'Course'))+scholarshipPanel(ctx,academicSummary(all.filter(r=>r.type==='Course'))) : ''
  const empty = all.length ? 'No records in this view.' : '<h3>' + heading + '</h3><p>' + hint + '</p>'
  return `<div class="stack">
    <div class="row" style="flex-wrap:wrap">${actions.join('')}</div>
    ${header}
    <section class="panel">
      ${all.length ? '<div class="row" style="flex-wrap:wrap">' + tabs.join('') + '</div>' : ''}
      ${filters(ctx,visible)}
      ${list || '<div class="empty">' + empty + '</div>'}
    </section>
  </div>`
}
