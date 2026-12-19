import {account, directory, decide} from './store.js'
import {button,esc} from './ui.js'

export function waiting(member){
 const message = {pending:'Your request is waiting for admin approval.',denied:'The administrator declined this request.',revoked:'The administrator revoked access.'}
 document.querySelector('#app').innerHTML='<section class="entry panel stack"><h1>LifeOS</h1><h2>Access '+esc(member?.status||'unavailable')+'</h2><p>'+esc(member?.email)+'</p><p>'+esc(message[member?.status]||'Contact your administrator.')+'</p><div class="row">'+button('Check again',()=>location.reload(),'primary')+button('Sign out',account)+'</div></section>'
}

export async function manage(){
 const modal=document.querySelector('#modal')
 if(!modal.open)modal.showModal()
 modal.classList.add('directory')
 modal.addEventListener('close',()=>modal.classList.remove('directory'),{once:true})
 const header='<div class="spread"><h2>Users</h2>'+button('Close',()=>modal.close())+'</div>'
 modal.innerHTML=header+'<p>Loading accounts…</p>'
 try{
  const rows=await directory()
  if(!rows.some(row=>row.is_admin))throw Error('Administrator access required.')
  if(!modal.open||!modal.classList.contains('directory'))return
  function renderRow(row){
    function control(label,status,css){
      return button(label,async()=>{
        if(!confirm(label+' access for '+row.email+'?'))return
        await decide(row,status)
        await manage()
      },css)
    }
    const controls=row.is_admin?'Owner':row.status==='approved'
      ?control('Revoke','revoked','danger')
      :(row.verified?control('Approve','approved','primary'):'')+
       (row.status==='pending'?control('Deny','denied','danger'):'')
    return `<tr><td><strong>${esc(row.email)}</strong><br><small>${row.is_admin?'Admin':'Member'} · ${esc(row.requested_at.slice(0,10))}</small></td>
      <td aria-label="Password hidden">••••••••</td>
      <td>${row.verified?'Verified':'Unverified'}</td>
      <td><span class="pill">${esc(row.status)}</span></td>
      <td><div class="row">${controls}</div></td></tr>`
  }
  modal.innerHTML=`<div class="stack">${header}
    <div class="spread"><strong>${rows.length} accounts · ${rows.filter(r=>r.status==='pending').length} pending</strong>${button('Refresh',manage,'link')}</div>
    <div class="row"><input class="grow" type="search" placeholder="Find an email" aria-label="Find an email">
      <select aria-label="Access status"><option value="">All statuses</option><option>pending</option><option>approved</option><option>denied</option><option>revoked</option></select></div>
    <div class="account-table"><table aria-label="User accounts">
     <thead><tr><th>Account</th><th>Password</th><th>Email</th><th>Access</th><th>Actions</th></tr></thead>
     <tbody>${rows.map(renderRow).join('')}</tbody></table><p hidden>No matching accounts.</p></div>
    <small>Passwords are managed by Supabase Auth. The dots are a fixed mask. Only verified accounts can be approved.</small></div>`
  const search=modal.querySelector('input'), filter=modal.querySelector('select')
  search.oninput=filter.onchange=()=>{
    let visible=0
    modal.querySelectorAll('tbody tr').forEach((tr,i)=>{
      tr.hidden=!rows[i].email.toLowerCase().includes(search.value.trim().toLowerCase())||
       !!filter.value&&filter.value!==rows[i].status
      if(!tr.hidden)visible++
    })
    modal.querySelector('p').hidden=visible>0
  }
 }catch(error){if(modal.classList.contains('directory'))modal.innerHTML=header+'<p class="danger">'+esc(error.message)+'</p>'}
}
