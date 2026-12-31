import {directory} from './store.js'
import {button,esc} from './ui.js'
import {isAdminMember} from './visitor.js'

export async function manage(){
 const modal=document.querySelector('#modal')
 if(!modal.open)modal.showModal()
 modal.classList.add('directory')
 modal.addEventListener('close',()=>modal.classList.remove('directory'),{once:true})
 const header='<div class="spread"><h2>Users</h2>'+button('Close',()=>modal.close())+'</div>'
 modal.innerHTML=header+'<p>Loading accounts…</p>'
 try{
  const rows=await directory()
  if(!rows.some(isAdminMember))throw Error('Administrator access required.')
  if(!modal.open||!modal.classList.contains('directory'))return
  function renderRow(row){
    return `<tr><td><strong>${esc(row.email)}</strong><br><small>${esc(String(row.requested_at||'').slice(0,10))}</small></td>
      <td>${row.verified?'Verified':'Unverified'}</td>
      <td><span class="pill">${isAdminMember(row)?'Administrator':'Public visitor only'}</span></td>
      <td>${esc(row.status)}</td></tr>`
  }
  modal.innerHTML=`<div class="stack">${header}
    <div class="spread"><strong>${rows.length} account${rows.length===1?'':'s'} · Administrator-only private workspace</strong>${button('Refresh',manage,'link')}</div>
    <div class="row"><input class="grow" type="search" placeholder="Find an email" aria-label="Find an email">
      <select aria-label="Access status"><option value="">All accounts</option><option value="admin">Administrator</option><option value="visitor">Visitor</option></select></div>
    <div class="account-table"><table aria-label="User accounts">
     <thead><tr><th>Account</th><th>Email verification</th><th>Effective access</th><th>Previous status</th></tr></thead>
     <tbody>${rows.map(renderRow).join('')}</tbody></table><p hidden>No matching accounts.</p></div>
    <small>All non-admin accounts have public-view access only. Passwords and authentication secrets are never shown or stored in this directory.</small></div>`
  const search=modal.querySelector('input'),filter=modal.querySelector('select')
  search.oninput=filter.onchange=()=>{
    let visible=0
    modal.querySelectorAll('tbody tr').forEach((tr,i)=>{
      tr.hidden=!String(rows[i].email||'').toLowerCase().includes(search.value.trim().toLowerCase())||
       !!filter.value&&filter.value!==(isAdminMember(rows[i])?'admin':'visitor')
      if(!tr.hidden)visible++
    })
    modal.querySelector('p').hidden=visible>0
  }
 }catch(error){if(modal.classList.contains('directory'))modal.innerHTML=header+'<p class="danger">'+esc(error.message)+'</p>'}
}
