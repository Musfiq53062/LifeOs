// Public-only illustrative content. No workspace, auth, data or network imports.
// These objects describe a fictional study and are not empirical evidence.
export const demoSteps = Object.freeze([
 Object.freeze({title:'Define',label:'Research question',state:'Draft',heading:'Start with a question you can test.',description:'A fictional study asks whether a simplified reading routine helps students locate an answer in a provided passage.',artifact:'Question · RQ-01',details:['Define the research question and hypothesis.','Choose the evidence needed before drawing a conclusion.'],gate:'Requires a reviewed protocol'}),
 Object.freeze({title:'Review',label:'Literature review',state:'Not sourced',heading:'Record the evidence, not an invented citation.',description:'Screen and summarize real sources before adding them to a literature library. This example intentionally contains no papers or made-up citation counts.',artifact:'Literature · checklist',details:['Add a source link and record the screening decision.','Separate a source summary from your own observations.'],gate:'No sources supplied in this demo'}),
 Object.freeze({title:'Prepare',label:'Dataset provenance',state:'Illustrative',heading:'Know where the material comes from.',description:'Imagine a synthetic collection of example passages for testing the workflow. There are no uploaded files, participant data or published dataset claims here.',artifact:'Dataset · provenance card',details:['Record generation or collection method and licensing.','Link the dataset version to the research question.'],gate:'No dataset actually uploaded'}),
 Object.freeze({title:'Experiment',label:'Experiment run',state:'Planned',heading:'Make the experiment reproducible.',description:'The illustrative run has a proposed procedure, a configuration checklist and a planned evaluation. Nothing has been executed.',artifact:'Run · protocol checklist',details:['Specify code revision, configuration and evaluation split.','Attach actual metrics and outputs only after execution.'],gate:'Not run · no measured outcomes'}),
 Object.freeze({title:'Verify',label:'Result and evidence gate',state:'Waiting',heading:'Evidence comes before conclusions.',description:'A result cannot become a verified research finding merely because a task is marked complete. The sample has no measurements, so no result is represented as verified.',artifact:'Result · evidence ledger',details:['Link measured outcomes and artifact provenance.','Review conflicting or missing evidence before counting a claim.'],gate:'No verified results'}),
 Object.freeze({title:'Write',label:'Manuscript',state:'Outline only',heading:'Write against the evidence trail.',description:'Build a manuscript checklist and link evidence from completed experiments. This fictional example remains an outline; it is not an accepted or published paper.',artifact:'Manuscript · outline',details:['Track draft sections and supporting references.','Export text or LaTeX for review; never submit automatically.'],gate:'No publication claim'})
])
export const demoLabel = 'Synthetic workflow · not actual research evidence'
export function clampStep(index){
 return Number.isInteger(index)&&index>=0&&index<demoSteps.length?index:0
}
export function demoPanel(index){
 const step=clampStep(index),record=demoSteps[step]
 // All markup values are compile-time fictional strings, never user inputs.
 return `<div class="demo-record-head"><div><span class="overline">Step ${String(step+1).padStart(2,'0')} / ${String(demoSteps.length).padStart(2,'0')}</span><h3>${record.heading}</h3></div><span class="demo-state">${record.state}</span></div>
 <p>${record.description}</p><div class="demo-artifact"><span class="demo-artifact-icon" aria-hidden="true">↳</span><div><span class="overline">Illustrative artifact</span><b>${record.artifact}</b></div></div>
 <ul class="demo-checklist">${record.details.map(detail=>`<li><span aria-hidden="true">○</span>${detail}</li>`).join('')}</ul>
 <div class="demo-gate"><span>Evidence gate</span><strong>${record.gate}</strong></div>`
}
export function renderDemo(){
 return `<div class="demo-workbench"><div class="demo-workbench-header"><div class="demo-window" aria-hidden="true"><i></i><i></i><i></i></div><b>Research Mission Control</b><span class="demo-state">Public preview</span></div>
 <div class="demo-workbench-body"><div class="demo-rail"><div class="overline">Research lifecycle</div><div class="demo-tabs" role="tablist" aria-label="Synthetic research workflow" aria-orientation="vertical">
 ${demoSteps.map((step,index)=>`<button type="button" role="tab" id="demo-tab-${index}" aria-controls="demo-step-panel" aria-selected="${index===0?'true':'false'}" tabindex="${index===0?'0':'-1'}" data-demo-step="${index}"><span aria-hidden="true" class="demo-step-number">${String(index+1).padStart(2,'0')}</span><span><b>${step.title}</b><small>${step.label}</small></span><span class="demo-tab-arrow" aria-hidden="true">›</span></button>`).join('')}
 </div></div><div class="demo-panel" id="demo-step-panel" role="tabpanel" tabindex="0" aria-labelledby="demo-tab-0" aria-live="polite">${demoPanel(0)}</div></div>
 <div class="demo-workbench-footer"><span><span class="demo-dot" aria-hidden="true"></span>${demoLabel}</span><span>Selections are not saved</span></div></div>`
}
export function bindDemo(root){
 // Public demo uses transient DOM state only. No persistence or external calls.
 const tabs=Array.from(root?.querySelectorAll?.('[data-demo-step]')??[])
 const panel=root?.querySelector?.('#demo-step-panel')
 if(tabs.length!==demoSteps.length||!panel?.setAttribute)return
 function choose(index,focus=false){
  const active=clampStep(index)
  tabs.forEach((tab,step)=>{
   tab.setAttribute('aria-selected',String(step===active))
   tab.tabIndex=step===active?0:-1
  })
  panel.setAttribute('aria-labelledby',`demo-tab-${active}`)
  panel.innerHTML=demoPanel(active)
  if(focus)tabs[active].focus()
 }
 tabs.forEach((tab,index)=>{
  tab.onclick=()=>choose(index)
  tab.onkeydown=event=>{
   const last=tabs.length-1
   const adjacent={ArrowDown:(index+1)%tabs.length,ArrowRight:(index+1)%tabs.length,ArrowUp:(index+last)%tabs.length,ArrowLeft:(index+last)%tabs.length,Home:0,End:last}
   if(!Object.hasOwn(adjacent,event.key))return
   event.preventDefault();choose(adjacent[event.key],true)
  }
 })
}
