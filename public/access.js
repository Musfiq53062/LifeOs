import {account, directory, decide} from './store.js'
import {button,esc} from './ui.js'

export function waiting(member){
 const message = {pending:'Your request is waiting for admin approval.',denied:'The administrator declined this request.',revoked:'The administrator revoked access.'}
 document.querySelector('#app').innerHTML='<section class="entry panel stack"><h1>LifeOS</h1><h2>Access '+esc(member?.status||'unavailable')+'</h2><p>'+esc(member?.email)+'</p><p>'+esc(message[member?.status]||'Contact your administrator.')+'</p><div class="row">'+button('Check again',()=>location.reload(),'primary')+button('Sign out',account)+'</div></section>'
}

export async function manage(){
 const modal=document.querySelector('#modal')
 if(!modal.open)modal.showModal()
 modal.innerHTML='<p>Loading requests…</p>'
 const header='<div class="spread"><h2>User access</h2>'+button('Close',()=>modal.close())+'</div>'
 try{
  const rows=await directory()
  const members=rows.filter(r=>!r.is_admin)
  const renderRow=row=>{
   function control(label,status,css){
    return button(label,async()=>{
     if(!confirm(label+' access for '+row.email+'?'))return
     await decide(row,status)
     await manage()
    },css)
   }
   return '<section class="item"><div class="grow"><strong>'+esc(row.email)+'</strong><br><small>'+esc(row.status)+' · '+(row.verified?'Verified':'Awaiting verification')+' · '+esc(row.requested_at.slice(0,10))+'</small></div><div class="row">'+
    (row.status==='approved'?control('Revoke','revoked','danger'):
     (row.verified?control('Approve','approved','primary'):'')+(row.status==='pending'?control('Deny','denied','danger'):''))+'</div></section>'
  }
  const pending=members.filter(r=>r.status==='pending')
  modal.innerHTML='<div class="stack">'+header+'<div class="spread"><h3>Pending · '+pending.length+'</h3>'+button('Refresh',manage,'link')+'</div><div>'+
    (pending.map(renderRow).join('')||'<p class="muted">No waiting requests.</p>')+'</div><h3>Previous decisions</h3><div>'+
    (members.filter(r=>r.status!=='pending').map(renderRow).join('')||'<p class="muted">No decisions yet.</p>')+'</div></div>'
 }catch(error){modal.innerHTML=header+'<p class="danger">'+esc(error.message)+'</p>'}
}
