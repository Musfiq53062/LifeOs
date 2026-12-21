// Keep the form vocabulary stable while using typed columns in PostgreSQL.
const dateColumn = {
  Project:'target_date', Assessment:'due_date', Paper:'submission_date',
  Experiment:'experiment_date', Application:'deadline', Task:'due_date',
  Event:'event_date', Note:'edited_on', Document:'edited_on',
  Budget:'budget_date', SavingsGoal:'target_date', Transaction:'posted_on'
}
const shared = new Set(['type','title','id','notes','updatedAt','linkedIds',
  'completions','versions','filename','attachment'])

export function encode(row, revision) {
  const fields = {}
  for (const [key,value] of Object.entries(row)) {
    if (shared.has(key) || value == null || value === '') continue
    if (key==='date' && !dateColumn[row.type]) continue
    const column = key==='date' ? dateColumn[row.type] : key==='time' ? 'start_time'
      : key==='end' ? 'end_time' : key.replace(/[A-Z]/g, c=>'_'+c.toLowerCase())
    fields[column]=value
  }
  const {id,type,title,notes,linkedIds:links,completions,attachment}=row
  return {id,type,title,notes,fields,revision,links,completions,attachment}
}

export function decode(entry) {
  const {record_type:type,id,title,notes,updated_at:updatedAt,fields}=entry
  const row={id,type,title,notes,updatedAt}
  for(const [key,value] of Object.entries(fields)) {
    if(value==null) continue
    if(key===dateColumn[type])row.date=value
    else if(key==='amount'&&typeof value==='string')row.amount=value.includes('.')?value.replace(/0+$/,'').replace(/\.$/,''):value
    else if(key==='start_time'||key==='end_time')row[key==='start_time'?'time':'end']=value.slice(0,5)
    else row[key.replace(/_([a-z])/g,(_,c)=>c.toUpperCase())]=value
  }
  if(type==='Note'||type==='Document')row.linkedIds=entry.links||[]
  if(type==='Document')row.filename=entry.filename
  if(type==='Task')row.completions=entry.completions||[]
  return row
}

