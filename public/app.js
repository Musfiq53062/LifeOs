import {waiting,manage} from './access.js'
let member, unlocked=false
import {assistant} from './assistant.js'
import * as db from './store.js'
import {button,action,esc,toast,editor,reset,palette} from './ui.js'
import * as plan from './planner.js'
import * as study from './study.js'
import * as library from './knowledge.js'
import * as finance from './finance.js'
import {overview,preferences} from './home.js'

const icons={
 Overview:'M3 3h7v7H3z M14 3h7v7h-7z M3 14h7v7H3z M14 14h7v7h-7z',
 Tasks:'M3 6l2 2 4-5 M3 16l2 2 4-5 M12 6h9 M12 16h9',
 Calendar:'M3 5h18v16H3z M3 10h18 M8 3v4 M16 3v4',
 Projects:'M2 6h8l2 3h10v11H2z M2 10h20',
 Academics:'M2 9l10-5 10 5-10 5z M6 11v6q6 5 12 0v-6 M22 9v8',
 Research:'M8 3h8 M10 3v7L3 21h18l-7-11V3 M7 15h10',
 Career:'M3 7h18v13H3z M8 7V4h8v3 M3 12q9 4 18 0 M12 13v3',
 Finance:'M20 8H4q-3-1 0-4h15 M3 6v14h18V8 M21 12h-6v4h6',
 Notes:'M4 3h16v12l-6 6H4z M14 21v-6h6 M8 8h8 M8 12h4',
 Documents:'M5 2h9l5 5v15H5z M14 2v6h5 M9 12h6 M9 16h6',
 Analytics:'M4 20V10 M11 20V4 M18 20v-7 M2 20h20',
 Notifications:'M4 18h16l-2-4V9a6 6 0 0 0-12 0v5z M10 21h4',
 Settings:'M3 6h6m4 0h8 M3 18h10m4 0h4 M9 4h4v4H9z M13 16h4v4h-4z'
}
function icon(d){
 return `<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linejoin="round" stroke-linecap="round"><path d="${d}"/></svg>`
}
const pages=Object.keys(icons)
const defaults={name:'',timezone:'Asia/Dhaka',currency:'BDT',theme:'Dark'}
const ctx={page:'Overview',rows:[],edit,save,remove,go,toast,esc,button,action,refresh,loadVersion:db.fileVersion,form:(...args)=>editor(ctx,...args)}
function edit(type,row={}){
 if(['Task','Event','Project'].includes(type))return plan.editPlan(ctx,type,row)
 if(type==='Document'&&row.id){
   return db.fileVersionIndex(row.id).then(versions=>library.editKnowledge(ctx,type,{...row,versions})).catch(e=>toast(e.message))
 }
 if(['Document','Note'].includes(type))return library.editKnowledge(ctx,type,row)
 if(study.studyPages[type])return study.editStudy(ctx,type,row)
 go('Finance')
}
async function save(row){
 const value={...row,id:row.id||crypto.randomUUID(),updatedAt:new Date().toISOString()}
 await db.put(value)
 if(value.type==='Document'){
   value.filename=value.attachment?.name||value.filename
   delete value.attachment
   delete value.versions
 }
 ctx.rows=[value,...ctx.rows.filter(r=>r.id!==value.id)]
 refresh()
 return value
}
async function remove(row){
 const linked=ctx.rows.find(r=>[r.projectId,r.parentId,r.dependencyId,r.datasetId,r.applicationId,r.subscription,r.courseId,r.linkId,r.paperId,r.account,r.destination,...(r.linkedIds||[])].includes(row.id))
 if(linked){alert('Unlink this from '+linked.title+' first.');return false}
 if(!confirm('Permanently delete “'+row.title+'” and all its versions?'))return false
 await db.drop(row)
 ctx.rows=ctx.rows.filter(r=>r.id!==row.id)
 refresh()
 return true
}
function go(page){
 ctx.page=page
 refresh()
 window.scrollTo(0,0)
}
const create=['Task','Event','Project','Note','Document','Course','Paper','Application'].map(t=>['New '+t.toLowerCase(),()=>edit(t)])
function search(){
 palette([['Ask LifeOS',()=>assistant(ctx)],...create,...pages.map(p=>['Go to '+p,()=>go(p)]),...ctx.rows.filter(r=>r.type!=='Preferences').map(r=>[r.type+' · '+r.title,()=>edit(r.type,r),[r.notes,r.tags,r.doi,r.authors,r.category,r.date].join(' ')])])
}
function content(page){
 if(['Calendar','Tasks','Projects'].includes(page))return plan.render(ctx)
 if(['Academics','Research','Career'].includes(page))return study.render(ctx)
 if(['Notes','Documents'].includes(page))return library.render(ctx)
 if(page==='Finance')return finance.render(ctx)
 if(page==='Settings')return preferences(ctx)
 return overview(ctx)
}
function refresh(){
 reset()
 const settings=ctx.settings={...defaults,...ctx.rows.find(r=>r.type==='Preferences')}
 ctx.today=new Date().toLocaleDateString('sv-SE',{timeZone:settings.timezone})
 document.documentElement.classList.toggle('light',settings.theme==='Light'||(settings.theme==='System'&&matchMedia('(prefers-color-scheme: light)').matches))
 const {page}=ctx
 document.title=page+' · LifeOS'
 const toggle=()=>document.querySelector('#rail').classList.toggle('open')
 const nav=pages.map((p,i)=>([4,8,10].includes(i)?`<div class="overline">${i===4?'Areas':i===8?'Library':'Workspace'}</div>`:'')+action(icon(icons[p])+p,()=>go(p),'nav '+(page===p?'active':''))).join('')
 const title=page==='Overview'?'Today'+(settings.name?', '+esc(settings.name):''):page
 document.querySelector('#app').innerHTML=`<aside id="rail"><div class="brand row">${icon('M12 2a10 10 0 1 0 0 20 10 10 0 1 0 0-20 M3 16Q15 18 16 3 M8 21Q9 9 21 8')}LifeOS</div>
 <nav>${member?.is_admin?button('Users',manage,'nav accent'):''}${nav}</nav><div class="grow"></div><small style="padding:20px 12px 0">Private cloud workspace</small>${button('Ask LifeOS',()=>assistant(ctx),'nav')}</aside>
 <div class="scrim"></div><main><header id="bar" class="row">
 ${action(icon('M3 5h18 M3 12h18 M3 19h18'),toggle,'mobile plain','Menu')}
 ${action(icon('M10 3a7 7 0 1 0 .1 0 M15 15l6 6')+'<span class="desktop">Search workspace</span><kbd class="desktop">Ctrl K</kbd>',search,'plain muted','Search workspace')}
 <span class="grow"></span>${button(db.cloud?'Sign out':'Sign in',db.account,'plain')}${action(icon(icons.Notifications),()=>go('Notifications'),'plain','Reminders')}
 ${button('＋ New',()=>palette(create),'primary')}</header>
 <div class="stack" id="canvas"><div class="spread"><h1>${title}</h1><span class="muted">${new Date().toLocaleDateString('en-GB',{weekday:'long',day:'numeric',month:'long',timeZone:settings.timezone})}</span></div>${content(page)}</div></main>`
 document.querySelector('.scrim').onclick=toggle
}
document.addEventListener('keydown',e=>{
 if(!unlocked||document.querySelector('dialog[open]'))return
 if(e.key==='Escape')document.querySelector('#rail')?.classList.remove('open')
 if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='k'){e.preventDefault();search()}
 if(!e.ctrlKey&&!e.metaKey&&!e.altKey&&e.key==='n'&&!e.target.closest('input,textarea,select')){e.preventDefault();edit('Task')}
})
async function boot(){
 if(await db.handleAuthRedirect())return
 if(!db.cloud)return db.account()
 member=await db.membership()
 if(!member?.verified||member.status!=='approved')return waiting(member)
 let imported=0,importFailed=false
 if(member.is_admin){
   try{imported=await db.importOwnerRecords()}
   catch{importFailed=true}
 }
 ctx.rows=(await db.list()).sort((a,b)=>b.updatedAt.localeCompare(a.updatedAt))
 refresh()
 unlocked=true
 if(imported)toast('Imported '+imported+' private records.')
 if(importFailed)document.querySelector('main').insertAdjacentHTML('afterbegin','<p role="alert">Could not import your starter records. Reload to retry.</p>')
 let checking=false
 async function recheck(){
   if(checking||document.hidden)return
   checking=true
   try{
     const current=await db.membership()
     if(!current?.verified||current.status!=='approved'||current.is_admin!==member.is_admin)location.reload()
   }catch{
     toast('Unable to verify access right now. Retrying automatically; server permissions still apply.')
   }
   finally{checking=false}
 }
 setInterval(recheck,60000)
 document.addEventListener('visibilitychange',recheck)
}
try{await boot()}catch(error){
 document.querySelector('#app').innerHTML='<section class="entry panel stack"><p>Unable to open workspace. '+esc(error.message)+'</p>'+button('Retry',()=>location.reload())+(db.cloud?button('Sign out',db.account):'')+'</section>'
}

