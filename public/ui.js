const modal=document.querySelector('#modal')
export const esc=value=>String(value??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;').replaceAll("'","&#39;")
let timer
export function toast(message){
  const n=document.querySelector('#notice')
  n.textContent=message
  clearTimeout(timer)
  timer=setTimeout(()=>n.textContent='',4200)
}

let index=0
const actions=new Map()
export function reset(){
  // Keep controls in active editors during a background refresh.
  const pending=new Set([...document.querySelectorAll('dialog[open] [data-act]')].map(b=>Number(b.dataset.act)))
  for(const key of actions.keys())if(!pending.has(key))actions.delete(key)
}
export function action(content,callback,css='',label='',attributes={}){
  actions.set(++index,callback)
  const attributesText=['aria-pressed','title','aria-expanded','aria-controls'].filter(k=>k in attributes).map(k=>' '+k+'="'+esc(attributes[k])+'"').join('')
  return '<button type="button"'+attributesText+' data-act="'+index+'" class="'+esc(css)+'" '+(label?'aria-label="'+esc(label)+'"':'')+'>'+content+'</button>'
}
export const button=(label,fn,css)=>action(esc(label),fn,css)
document.addEventListener('click',async e=>{
  const target=e.target.closest('[data-act]')
  if(!target)return
  if(target.disabled)return
  target.disabled=true
  try{await actions.get(Number(target.dataset.act))?.(e)}
  catch(error){toast(error.message)}
  finally{target.disabled=false}
})

function field(f,row){
  const value=row[f.key]??f.value??''
  const props=['min','max','step','placeholder'].filter(k=>f[k]!=null).map(k=>k+'="'+esc(f[k])+'"').join(' ')
  const attr=(f.key==='title'?'maxlength="500" ':'')+'name="'+esc(f.key)+'" '+props+(f.required?' required':'')
  let control='<input type="'+esc(f.type||'text')+'" '+attr+' value="'+esc(value)+'">'
  if(f.type==='textarea')control='<textarea '+attr+'>'+esc(value)+'</textarea>'
  if(f.type==='select')control='<select '+attr+'>'+f.options.map(o=>{
    const [id,label]=Array.isArray(o)?o:[o,o]
    return '<option value="'+esc(id)+'" '+(id===value?'selected':'')+'>'+esc(label)+'</option>'
  }).join('')+'</select>'
  return '<label>'+esc(f.label)+control+'</label>'
}

export function editor(ctx,type,row,fields,options={}){
  const all=[{key:'title',label:options.titleLabel||'Title',required:true},...fields]
  if(!options.noNotes)all.push({key:'notes',label:'Notes',type:'textarea'})
  modal.innerHTML='<form class="stack"><div class="spread"><h2>'+(row.id?'Edit ':'New ')+esc(type)+'</h2>'+
    button('Cancel',()=>{if(canClose())modal.close()},'plain')+'</div><div class="grid">'+all.map(f=>field(f,row)).join('')+
    '</div>'+(options.extra||'')+'<div class="error" role="alert"></div><div class="spread">'+
    (row.id&&!options.noDelete?button('Delete',async()=>{if(await ctx.remove(row))modal.close()},'danger'):'<span></span>')+
    '<button class="primary" type="submit">Save</button></div></form>'
  const form=modal.querySelector('form')
  const submit=form.querySelector('[type=submit]')
  let dirty=false
  const warn=e=>{if(dirty||submit.disabled){e.preventDefault();e.returnValue=true}}
  const canClose=()=>!submit.disabled&&(!dirty||confirm('Discard your unsaved changes?'))
  form.oninput=()=>{dirty=true}
  window.addEventListener('beforeunload',warn)
  const onCancel=e=>{if(!canClose())e.preventDefault()}
  modal.addEventListener('cancel',onCancel)
  modal.addEventListener('close',()=>{
    modal.removeEventListener('cancel',onCancel)
    window.removeEventListener('beforeunload',warn)
  },{once:true})
  form.onsubmit=async e=>{
    e.preventDefault()
    const data={...row,...Object.fromEntries(new FormData(form)),type}
    data.title=data.title.trim()
    if(submit.disabled)return
    for(const field of form.elements)field.disabled=true
    try{
      const error=!data.title?'Enter a title.':options.validate?.(data)
      if(error)throw Error(error)
      await (options.submit||ctx.save)(data)
      modal.close()
      toast('Saved')
    }catch(err){form.querySelector('.error').textContent=err.message}
    finally{for(const field of form.elements)field.disabled=false}
  }
  modal.showModal()
  form.elements.namedItem('title').focus()
}

export function palette(entries){
  modal.innerHTML='<div class="stack"><div class="spread"><h2>Find or create</h2>'+button('Close',()=>modal.close(),'plain')+'</div><input aria-label="Search" placeholder="Search records and actions" role="combobox" aria-autocomplete="list" aria-controls="matches" aria-expanded="true" autofocus><div role="status" class="small muted"></div><section id="matches" role="listbox" aria-label="Results"></section></div>'
  const input=modal.querySelector('input'), results=modal.querySelector('section')
  const status=modal.querySelector('[role=status]')
  let index=0
  function highlight(i,scroll=true){
    const all=results.children
    if(!all.length){input.removeAttribute('aria-activedescendant');return}
    all[index]?.setAttribute('aria-selected','false')
    index=(i+all.length)%all.length
    all[index].setAttribute('aria-selected','true')
    input.setAttribute('aria-activedescendant',all[index].id)
    if(scroll)all[index].scrollIntoView({block:'nearest'})
  }
  const indexText=entries.map(([name,,keywords])=>(name+' '+(keywords||'')).normalize().toLowerCase())
  input.oninput=()=>{
    const q=input.value.trim().normalize().toLowerCase()
    const terms=q.split(/\s+/)
    const matches=entries.filter((_,i)=>terms.every(term=>indexText[i].includes(term)))
    if(q)matches.sort(([a],[b])=>Number(b.toLowerCase().includes(q))-Number(a.toLowerCase().includes(q)))
    results.replaceChildren(...matches.map(([name,fn],i)=>{
      const b=document.createElement('button')
      b.type='button'
      b.id='match-'+i
      b.tabIndex=-1
      b.setAttribute('role','option')
      b.textContent=name
      b.className='nav'
      b.onclick=async()=>{modal.close();try{await fn()}catch(error){toast(error.message)}}
      return b
    }))
    results.scrollTop=0
    status.textContent=matches.length?matches.length+' results · ↑ ↓ to choose · Enter to open':'No matches'
    highlight(0,false)
  }
  input.onkeydown=e=>{
    if(e.isComposing)return
    if(e.key==='Enter'){e.preventDefault();results.children[index]?.click()}
    if(e.key==='ArrowDown'||e.key==='ArrowUp'){
      e.preventDefault()
      highlight(index+(e.key==='ArrowUp'?-1:1))
    }
  }
  input.oninput()
  modal.showModal()
  input.focus()
}
