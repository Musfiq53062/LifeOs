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
  for(const key of actions.keys()){
    if(!document.querySelector('dialog [data-act="'+key+'"]'))actions.delete(key)
  }
}
export function action(content,callback,css='',label=''){
  actions.set(++index,callback)
  return '<button type="button" data-act="'+index+'" class="'+esc(css)+'" '+(label?'aria-label="'+esc(label)+'"':'')+'>'+content+'</button>'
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
    button('Cancel',()=>modal.close(),'plain')+'</div><div class="grid">'+all.map(f=>field(f,row)).join('')+
    '</div>'+(options.extra||'')+'<div class="error" role="alert"></div><div class="spread">'+
    (row.id&&!options.noDelete?button('Delete',async()=>{if(await ctx.remove(row))modal.close()},'danger'):'<span></span>')+
    '<button class="primary" type="submit">Save</button></div></form>'
  const form=modal.querySelector('form')
  form.onsubmit=async e=>{
    e.preventDefault()
    const data={...row,...Object.fromEntries(new FormData(form)),type}
    data.title=data.title.trim()
    const submit=form.querySelector('[type=submit]')
    if(submit.disabled)return
    submit.disabled=true
    try{
      const error=!data.title?'Enter a title.':options.validate?.(data)
      if(error)throw Error(error)
      await (options.submit||ctx.save)(data)
      modal.close()
      toast('Saved')
    }catch(err){form.querySelector('.error').textContent=err.message}
    finally{submit.disabled=false}
  }
  modal.showModal()
  form.elements.namedItem('title').focus()
}

export function palette(entries){
  modal.innerHTML='<div class="stack"><div class="spread"><h2>Find or create</h2>'+button('Close',()=>modal.close(),'plain')+'</div><input aria-label="Search" placeholder="Search records and actions…" autofocus><section></section></div>'
  const input=modal.querySelector('input'), results=modal.querySelector('section')
  input.oninput=()=>{
    const matches=entries.filter(([name,,keywords])=>(name+' '+(keywords||'')).toLowerCase().includes(input.value.toLowerCase())).slice(0,40)
    results.replaceChildren(...matches.map(([name,fn])=>{
      const b=document.createElement('button')
      b.textContent=name
      b.className='nav'
      b.onclick=()=>{modal.close();fn()}
      return b
    }))
    if(!matches.length)results.textContent='No matches'
  }
  input.onkeydown=e=>{if(e.key==='Enter')results.querySelector('button')?.click()}
  input.oninput()
  modal.showModal()
  input.focus()
}
