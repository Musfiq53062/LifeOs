// Keep personal details in the current approved workspace. Printing and download
// use only the entries a user included in the draft.
export function scholarship(summary,rules={}){
 const minimum=Number(rules.cgpa),credits=Number(rules.credits)
 if(!rules.cgpa||!rules.credits||!Number.isFinite(minimum)||!Number.isFinite(credits)||minimum<0||credits<0)return 'Set your minimum CGPA and graded credits.'
 if(summary.cgpa==null)return 'Add graded courses on one scale to check your targets.'
 if(minimum>summary.scale)return 'Your CGPA target exceeds your course grading scale.'
 const remaining=Math.max(0,credits-summary.gradedCredits)
 const gap=Math.max(0,minimum-summary.cgpa)
 return !remaining&&!gap?'Both targets met. Verify the remaining requirements with your institution.':
   [remaining?remaining.toFixed(2)+' more graded credits needed':'Credit target met',gap?'CGPA shortfall of '+gap.toFixed(3):'CGPA target met'].join(' · ')
}
export function scholarshipPanel(ctx,summary){
 const rules=ctx.settings?.options?.scholarship||{}
 const edit=()=>ctx.form('Scholarship',{title:rules.title||'My academic targets',...rules},[
  {key:'cgpa',label:'Minimum CGPA',type:'number',min:0,step:.001,required:true},
  {key:'credits',label:'Minimum graded credits',type:'number',min:0,step:.01,required:true}
 ],{noNotes:true,noDelete:true,titleLabel:'Award or target',submit:r=>ctx.save({...ctx.settings,type:'Preferences',title:ctx.settings.title||'Preferences',
   options:{...ctx.settings.options,scholarship:{title:r.title,cgpa:r.cgpa,credits:r.credits}}})})
 return `<section class="panel stack"><div class="spread"><h2>${ctx.esc(rules.title||'Scholarship targets')}</h2>${ctx.button('Set targets',edit)}</div>
 <small>Based on your own criteria and recorded grades. This check does not determine eligibility.</small>
 ${rules.cgpa?`<div>CGPA ${ctx.esc(rules.cgpa)} · ${ctx.esc(rules.credits)} graded credits</div>`:''}
 <p>${ctx.esc(scholarship(summary,rules))}</p></section>`
}
const headings={Skill:'Skills',Portfolio:'Links',Achievement:'Achievements',Certification:'Certifications',Paper:'Research',Dataset:'Datasets',Project:'Projects',Course:'Coursework',Goal:'Goals'}
const group=r=>r.type==='ProfileItem'?r.kind:r.type
export function resumeText(name,role,records){
 const lines=[name.trim(),role.trim()]
 const ordered=role.startsWith('Research')?['Paper','Dataset','Project','Skill']:['Skill','Project','Paper','Dataset']
 for(const type of new Set([...ordered,...Object.keys(headings)])){
  const selected=records.filter(r=>group(r)===type)
  if(!selected.length)continue
  lines.push('',headings[type].toUpperCase())
  for(const r of selected){
   lines.push([r.title,r.version,r.venue,r.year,r.status].filter(Boolean).join(' · '))
   if(r.authors)lines.push(r.authors)
   if(r.notes)lines.push(r.notes.trim())
   for(const link of [r.url,r.repository,r.demo,r.doi&&'https://doi.org/'+r.doi])if(link)lines.push(link)
  }
 }
 return lines.join('\n')
}
export function resumeDialog(ctx){
 const modal=document.querySelector('#modal'),{esc}=ctx
 const records=ctx.rows.filter(r=>Object.hasOwn(headings,group(r)))
 const roles=['Research intern','AI/ML engineer intern','Software engineer intern','Data analyst intern']
 modal.innerHTML=`<form class="stack"><div class="spread"><h2>Build a CV</h2><button type="button">Cancel</button></div>
 <label>Name<input required name="person" value="${esc(ctx.settings?.name||'')}"></label>
 <label>Role<select name="position">${roles.map(r=>'<option>'+r+'</option>').join('')}</select></label>
 <small>Choose the records to include. Check private notes before printing or sharing.</small>
 <div class="dialog-list">${records.map((r,i)=>`<label class="row"><input type="checkbox" name="source" value="${i}">${esc(group(r))} · ${esc(r.title)}</label>`).join('')||'Add projects, profile items or papers first.'}</div>
 <button type="button" data-build>Generate draft</button>
 <label>Editable CV<textarea required name="draft" rows="10"></textarea></label><p role="status"></p>
 <div class="row"><button type="button" data-print>Print / Save PDF</button><button class="primary">Save CV version</button></div></form>`
 const form=modal.querySelector('form'),f=form.elements,status=form.querySelector('[role=status]')
 form.querySelector('button').onclick=()=>modal.close()
 form.querySelector('[data-build]').onclick=()=>{
  const selected=new FormData(form).getAll('source').map(i=>records[Number(i)])
  if(!selected.length){status.textContent='Select at least one record.';return}
  if(f.draft.value&&!confirm('Replace the current draft?'))return
  f.draft.value=resumeText(f.person.value,f.position.value,selected)
  status.textContent='Review and edit the draft before saving.'
 }
 form.querySelector('[data-print]').onclick=()=>printText(f.draft.value)
 form.onsubmit=async e=>{
  e.preventDefault()
  const submit=form.querySelector('.primary')
  submit.disabled=true
  try{
    await ctx.save({type:'ProfileItem',title:f.position.value+' CV',kind:'CV version',version:ctx.today,notes:f.draft.value})
    modal.close()
    ctx.toast('CV version saved')
  }catch(e){status.textContent=e.message}
  finally{submit.disabled=false}
 }
 modal.showModal()
}
export function printText(text){
 if(!text?.trim())return
 const page=document.createElement('article')
 page.id='print-sheet'
 for(const [i,line] of text.split('\n').entries()){
   const el=document.createElement(i===0?'h1':/^[A-Z ]{3,}$/.test(line)?'h2':'p')
   el.textContent=line
   page.append(el)
 }
 document.body.append(page)
 try{window.print()}finally{page.remove()}
}
