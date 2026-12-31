import {downloadCalendar} from './calendar-export.js'
// Calendar dates are floating wall dates in the workspace timezone. Using UTC
// for arithmetic avoids adding or losing a day when the local offset changes.
const statuses = ['To do', 'In progress', 'Done']
const priorities = ['High', 'Medium', 'Low']
const days = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']
const dayMs = 86400000
const iso = d => d.toISOString().slice(0, 10)
const shift = (date, count) => iso(new Date(Date.parse(date) + count * dayMs))
const monday = date => shift(date, -((new Date(date).getUTCDay() + 6) % 7))
const label = (date, options) => new Date(date).toLocaleDateString('en-GB', { timeZone: 'UTC', ...options })
const dateLabel = date => label(date, { weekday: 'short', day: 'numeric', month: 'short' })

export function agenda(rows, date) {
  return rows.filter(row => {
    if (row.type !== 'Event' || !row.date || row.date > date || (row.until && date > row.until)) return false
    if (row.date === date || row.repeat === 'Daily') return true
    if (row.repeat === 'Weekly') return (Date.parse(date) - Date.parse(row.date)) % (7 * dayMs) === 0
    return row.repeat === 'Monthly' && row.date.slice(-2) === date.slice(-2)
  }).sort((a,b) => a.time.localeCompare(b.time))
}

export function conflicts(events) {
  const ids = new Set()
  for (const a of events) {
    for (const b of events) {
      if (a.id !== b.id && a.time < b.end && b.time < a.end) ids.add(a.id).add(b.id)
    }
  }
  return ids
}

export function taskError(rows, row) {
  if (row.repeat && row.repeat !== 'Never' && row.completions?.includes(row.date))
    return 'This occurrence is already complete. Choose a new due date.'
  if (row.repeat && row.repeat !== 'Never' && !row.date) return 'Choose a due date for a repeating task.'
  // Traverse both edges so a subtask cannot depend indirectly on itself.
  const visited = new Set()
  const pending = [row.parentId, row.dependencyId]
  while (pending.length) {
    const id = pending.pop()
    if (!id || visited.has(id)) continue
    if (id === row.id) return 'This task would link back to itself.'
    visited.add(id)
    const task = rows.find(r => r.id === id)
    if (task) pending.push(task.parentId, task.dependencyId)
  }
  if (row.status === 'Done' && row.dependencyId && rows.find(r => r.id === row.dependencyId)?.status !== 'Done') {
    return 'Finish the dependency first.'
  }
}

function nextDate(task) {
  const used=new Set(task.completions || [])
  let date=task.date
  do {date=shift(date,task.repeat==='Weekly'?7:1)} while (used.has(date))
  return date
}

async function saveTask(ctx, task) {
  if (task.status === 'Done' && ['Daily', 'Weekly'].includes(task.repeat)) {
    const date = nextDate(task)
    await ctx.save({ ...task, date, status: 'To do', completions: [...(task.completions || []), task.date] })
    ctx.toast('Completed · next due ' + date)
  } else {
    await ctx.save(task)
  }
}

export async function toggleTask(ctx, task) {
  const changed = { ...task, status: task.status === 'Done' ? 'To do' : 'Done' }
  const error = taskError(ctx.rows, changed)
  if (error) return ctx.toast(error)
  try { await saveTask(ctx, changed) } catch (e) { ctx.toast(e.message) }
}

const field = (key, label, type = 'text', extra = {}) => ({key, label, type, ...extra})
const select = (key, label, options) => field(key, label, 'select', {options})

export function editPlan(ctx, type, row = {}) {
  const {rows, form, today, settings} = ctx
  const links = (...types) => [['', 'None'], ...rows
    .filter(r => types.includes(r.type) && r.id !== row.id)
    .map(r => [r.id, types.length > 1 ? r.type + ' · ' + r.title : r.title])]
  const project = select('projectId', 'Project', links('Project'))
  const tags = field('tags', 'Tags', 'text', {placeholder:'Separate with commas'})
  if (type === 'Project') {
    return form(type, row, [
      select('status', 'Status', ['Active', 'Planned', 'On hold', 'Completed']),
      select('category', 'Area', ['Personal', 'Academic', 'Research', 'Software']),
      field('date', 'Target date', 'date'), field('repository', 'Repository', 'url'),
      field('demo', 'Live demo', 'url'), tags
    ], {validate: r => [r.repository, r.demo].some(url => url && !/^https?:\/\//i.test(url)) ? 'Use HTTP or HTTPS links.' : ''})
  }
  if (type === 'Event') {
    return form(type, {date:today, time:'09:00', end:'10:00', ...row}, [
      field('date', 'Starts on', 'date', {required:true}),
      field('time', 'Start · ' + settings.timezone, 'time', {required:true}),
      field('end', 'End', 'time', {required:true}),
      select('repeat', 'Repeat', ['Never', 'Daily', 'Weekly', 'Monthly']),
      field('until', 'Last repeat date (optional)', 'date'),
      field('category', 'Category'), project, select('linkId', 'Task or course', links('Task','Course'))
    ], {validate: r => {
      if (r.time >= r.end) return 'End time must be later on the same day.'
      if (r.until && r.until < r.date) return 'The last repeat date cannot precede the start.'
    }})
  }
  return form(type, {priority:'Medium', status:'To do', ...row}, [
    select('status','Status', statuses), select('priority','Priority', priorities),
    field('date','Due date','date'), project,
    select('category', 'Kind', ['Task','Milestone','Goal','Habit']),
    select('repeat','Repeat on completion', ['Never','Daily','Weekly']),
    select('parentId','Parent task', links('Task')), select('dependencyId','Blocked by', links('Task')),
    field('minutes','Minutes logged','number',{min:0,step:1}), tags
  ], {validate: r => taskError(rows,r), submit: r => saveTask(ctx,r)})
}

let taskView = 'List', filter = 'All', sort = 'Due date', query = ''
let calendarView = 'Month', cursor = ''
export function calendarDay(date){cursor=date}
export function careerDates(rows,date){
  const items=[]
  for (const r of rows.filter(r=>r.type==='Application')){
    if(r.interview===date&&!rows.some(t=>t.type==='Event'&&r.id&&t.applicationId===r.id&&t.date===date))
      items.push({record:r,label:'Interview'})
    if(r.followup===date&&!rows.some(t=>t.type==='Task'&&r.id&&t.applicationId===r.id&&t.date===date))
      items.push({record:r,label:'Follow-up'})
  }
  return items
}
const wrap = 'display:flex;flex-wrap:wrap;align-items:center;gap:8px'
const empty = text => '<div class="empty">' + text + '</div>'
function choices(ctx, values, current, set) {
  return '<div style="' + wrap + '">' + values.map(value => ctx.button(value, () => {
    set(value)
    ctx.refresh()
  }, current === value ? 'primary' : '')).join('') + '</div>'
}

function taskItem(ctx, task, compact = false) {
  const {button, esc, rows, today, edit} = ctx
  const done = task.status === 'Done'
  const detail = [task.priority, task.date && (task.date < today && !done ? 'Overdue ' : '') + dateLabel(task.date),
    rows.find(r=>r.id===task.projectId)?.title, task.category !== 'Task' && task.category,
    !compact && task.status, task.repeat !== 'Never' && task.repeat, task.completions?.length && task.completions.length + ' completed']
  return `<div class="item" style="flex-wrap:wrap">
    <div class="grow" style="min-width:0;overflow-wrap:anywhere">
    ${button(task.title, () => edit('Task',task))}
    <div class="muted" style="margin-top:6px">${esc(detail.filter(Boolean).join(' · '))}</div></div>
    ${button(done ? 'Reopen' : 'Complete', () => toggleTask(ctx,task))}
    </div>`
}

function tasks(ctx) {
  const {rows, today, button, edit, esc, refresh} = ctx
  const filtered = rows.filter(r => r.type === 'Task'
    && (filter === 'All' || r.status === filter || (filter === 'High' && r.priority === 'High'))
    && (taskView !== 'Focus' || (r.status !== 'Done' && (r.priority === 'High' || (r.date && r.date <= today))))
    && [r.title,r.tags,r.notes,r.category].join(' ').toLowerCase().includes(query.toLowerCase()))
  const order = r => sort === 'Due date' ? r.date || 'z' : sort === 'Title' ? r.title : String(priorities.indexOf(r.priority))
  filtered.sort((a,b) => order(a).localeCompare(order(b)))
  const board = taskView === 'Board'
  const list = items => items.map(t => taskItem(ctx,t,board)).join('') || empty('No tasks here.')
  function search() {
    query = document.getElementById('task-search').value.trim()
    refresh()
  }
  return `<div class="stack"><div class="spread" style="${wrap}">
    ${choices(ctx,['List','Board','Focus'],taskView,v=>taskView=v)}
    ${button('+ New task',()=>edit('Task',{date:today}),'primary')}</div>
    <div style="${wrap}"><input id="task-search" type="search" style="width:min(220px,100%)" value="${esc(query)}" placeholder="Title, notes or tags" aria-label="Search tasks">
    ${button('Search',search,'task-submit')}${filtered.length?button('Bulk edit',()=>bulkDialog(ctx,filtered)):''}${query ? button('Clear',()=>{query='';refresh()}) : ''}
    ${button('Sort · ' + sort,()=>{sort=({'Due date':'Priority',Priority:'Title',Title:'Due date'})[sort];refresh()})}</div>
    ${choices(ctx,['All',...statuses,'High'],filter,v=>filter=v)}
    ${taskView === 'Focus' ? '<span class="muted">Open tasks due by today or marked high priority</span>' : ''}
    ${board ? `<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(min(240px,100%),1fr));gap:12px">
    ${statuses.map(s => `<section class="panel"><h3>${s}</h3>${list(filtered.filter(r=>r.status===s))}</section>`).join('')}</div>`
    : `<section class="panel">${list(filtered)}</section>`}</div>`
}

function projects(ctx) {
  const {rows, button, edit, esc} = ctx
  const cards = rows.filter(r=>r.type==='Project').map(p=>{
    const related = rows.filter(r=>r.projectId===p.id || r.linkedIds?.includes(p.id))
    const work = related.filter(r=>r.type==='Task')
    const count = work.filter(r=>r.status==='Done').length
    const links = [p.repository,p.demo].map((url,i)=> /^https?:\/\//i.test(url) ?
      `<a href="${esc(url)}" target="_blank" rel="noopener noreferrer">${i?'Demo':'Repository'}</a>` : '').join(' ')
    return `<section class="panel stack"><div class="spread" style="${wrap}">
      <h3>${esc(p.title)}</h3>${button('Edit',()=>edit('Project',p))}</div>
      <div class="muted">${esc([p.category,p.status,p.date].filter(Boolean).join(' · '))} ${links}</div>
      <div>${count} of ${work.length} tasks complete</div>
      <progress aria-label="Task progress" style="width:100%;accent-color:var(--accent)" max="${work.length||1}" value="${count}"></progress>
      <div style="${wrap}">${button('+ Task',()=>edit('Task',{projectId:p.id}))}
      ${button('+ Milestone',()=>edit('Task',{projectId:p.id,category:'Milestone'}))}
      ${button('+ Event',()=>edit('Event',{projectId:p.id}))}</div>
      <div>${work.map(r=>taskItem(ctx,r)).join('')}</div>
      <div style="${wrap}">${related.filter(r=>r.type!=='Task').map(r=>button(r.type+' · '+r.title,()=>edit(r.type,r))).join('')}</div></section>`
  })
  return `<div class="stack"><div>${button('+ New project',()=>edit('Project'),'primary')}</div>
    <div class="grid">${cards.join('') || empty('Start a project to group tasks, milestones and resources.')}</div></div>`
}

function calendar(ctx) {
  const {today,rows,button,refresh,edit,esc,settings} = ctx
  if (!cursor) cursor = today
  const month = calendarView === 'Month'
  const first = cursor.slice(0,7) + '-01'
  const start = month ? monday(first) : calendarView === 'Week' ? monday(cursor) : cursor
  const span = month ? 42 : calendarView === 'Day' ? 1 : 7
  function jump(date) { cursor = date; refresh() }
  function move(n) {
    if (!month) return jump(shift(cursor,n*span))
    const d = new Date(first)
    d.setUTCMonth(d.getUTCMonth()+n)
    jump(iso(d))
  }
  function deadlines(date) {
    return rows.filter(r=>r.date===date && ['Task','Project','Paper','Application','Assessment','Experiment'].includes(r.type))
  }
  const dates = Array.from({length:span},(_,i)=>shift(start,i))
  const cells = dates.map(date=>{
    const count = deadlines(date).length + agenda(rows,date).length + careerDates(rows,date).length
    const text=String(Number(date.slice(-2))) + (count?'·':'')
    const label=dateLabel(date)+' · '+count+' scheduled'
    const cell=ctx.action?ctx.action(text,()=>jump(date),'plain'+(cursor===date?' active':''),label,{'aria-pressed':cursor===date}):button(text,()=>jump(date))
    return `<div class="${date===today?'calendar-today':''}" style="opacity:${date.slice(0,7)===first.slice(0,7)?1:0.72}" title="${date} · ${count} scheduled">${cell}</div>`
  })
  function day(date) {
    const events = agenda(rows,date)
    const overlap = conflicts(events)
    const items = events.map(r => `<div class="item" style="flex-wrap:wrap">
      <span>${esc(r.time)} – ${esc(r.end)}</span>${button(r.title,()=>edit('Event',r))}
      ${overlap.has(r.id)?'<span class="danger">Overlap</span>':''}
      ${r.repeat && r.repeat!=='Never'?'<span class="pill">'+esc(r.repeat)+' series</span>':''}</div>`)
    for (const {record,label} of careerDates(rows,date)) {
      items.push(`<div class="item">${label} ${button(record.title,()=>edit('Application',record))}</div>`)
    }
    for (const r of deadlines(date)) {
      items.push(`<div class="item" style="flex-wrap:wrap"><span class="muted">${esc(r.type)}</span>${button(r.title,()=>edit(r.type,r))}</div>`)
    }
    if (!items.length && calendarView==='Agenda') return ''
    return `<section class="panel"><div class="spread"><h3>${dateLabel(date)}</h3>
      ${button('+ Event',()=>edit('Event',{date}))}</div>${items.join('')||empty('Nothing scheduled.')}</section>`
  }
  return `<div class="stack"><div class="spread" style="${wrap}">
    ${choices(ctx,['Day','Week','Month','Agenda'],calendarView,v=>calendarView=v)}
    ${button('Export calendar',()=>downloadCalendar(rows,settings.timezone))}${button('+ New event',()=>edit('Event',{date:cursor}),'primary')}</div>
    <div style="${wrap}">${button('Previous',()=>move(-1))}${button('Today',()=>jump(today))}${button('Next',()=>move(1))}
    <strong>${label(cursor,{month:'long',year:'numeric'})}</strong> <span class="muted">${esc(settings.timezone)}</span></div>
    ${month ? `<div class="panel month"><div style="display:grid;grid-template-columns:repeat(7,minmax(0,1fr));text-align:center;gap:8px 0">
      ${days.map(d=>'<span class="muted">'+d+'</span>').join('')}${cells.join('')}</div></div>` : ''}
    ${(month ? [cursor] : dates).map(day).join('')||empty('No plans for these seven days.')}</div>`
}

export function render(ctx) {
  return ({Tasks:tasks, Projects:projects, Calendar:calendar})[ctx.page](ctx)
}

export function bulkChanges(rows,ids,mode,value) {
 const chosen=rows.filter(r=>r.type==='Task'&&ids.has(r.id))
 if(!chosen.length)throw Error('Choose at least one task.')
 return chosen.map(r=>{
   if(mode==='priority'&&priorities.includes(value))return {...r,priority:value}
   if(mode==='date'&&/^\d{4}-\d{2}-\d{2}$/.test(value)&&Number.isFinite(Date.parse(value))&&iso(new Date(value))===value){
     const error=taskError(rows,{...r,date:value})
     if(error)throw Error(r.title+' · '+error)
     return {...r,date:value}
   }
   if(mode!=='status'||!statuses.includes(value))throw Error('Choose a valid value.')
   const changed={...r,status:value}
   const error=taskError(rows,changed)
   if(error)throw Error(r.title+' · '+error)
   if(value==='Done'&&['Daily','Weekly'].includes(r.repeat))
     return {...changed,status:'To do',date:nextDate(r),completions:[...(r.completions||[]),r.date]}
   return changed
 })
}
function bulkDialog(ctx,tasks){
 const modal=document.querySelector('#modal')
 const options=values=>values.map(v=>'<option>'+v+'</option>').join('')
 modal.innerHTML=`<form class="stack"><div class="spread"><h2>Edit tasks</h2><button type="button">Cancel</button></div>
 <div class="grid"><label>Change<select name="mode"><option value="status">Status</option><option value="priority">Priority</option><option value="date">Due date</option></select></label>
 <label>New value<select name="setting">${options(statuses)}</select><input name="day" type="date" value="${ctx.today}" hidden></label></div>
 <label class="row"><input type="checkbox" name="selectAll">Select all shown</label>
 <div class="dialog-list">${tasks.map(t=>`<label class="row"><input name="task" type="checkbox" value="${ctx.esc(t.id)}">${ctx.esc(t.title)}</label>`).join('')}</div>
 <p role="alert"></p><button class="primary">Apply changes</button></form>`
 const form=modal.querySelector('form'),f=form.elements
 form.querySelector('button').onclick=()=>modal.close()
 f.selectAll.onchange=()=>form.querySelectorAll('[name=task]').forEach(b=>b.checked=f.selectAll.checked)
 f.mode.onchange=()=>{
   f.setting.hidden=f.mode.value==='date'
   f.day.hidden=!f.setting.hidden
   f.setting.innerHTML=options(f.mode.value==='priority'?priorities:statuses)
 }
 form.onsubmit=async e=>{
   e.preventDefault()
   const submit=form.querySelector('.primary')
   submit.disabled=true
   try{
    const ids=new Set(new FormData(form).getAll('task'))
    const changes=bulkChanges(ctx.rows,ids,f.mode.value,f.setting.hidden?f.day.value:f.setting.value)
    if(!confirm('Update '+changes.length+' selected tasks?'))return
    await ctx.saveMany(changes)
    modal.close()
    ctx.toast('Updated '+changes.length+' tasks.')
   }catch(error){form.querySelector('[role=alert]').textContent=error.message}
   finally{submit.disabled=false}
 }
 modal.showModal()
}
