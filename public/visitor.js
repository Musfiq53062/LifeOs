// The public page is a static product tour, never a view of private records.
import {renderDemo,bindDemo} from './demo.js'
import {registerPublicShell,removePublicShell} from './public-shell.js'
export function isAdminMember(member){
 return member?.is_admin===true&&member?.verified===true&&member?.status==='approved'
}
const features=[
 ['01','Research','Research Mission Control','Connect questions, evidence, dataset provenance, experiment runs and manuscript drafts. Keep claimed findings separate from plans and unverified observations.'],
 ['02','Focus','Personal execution','Capture an idea, decide the next action, plan a realistic day or week, and review progress.'],
 ['03','Learn','Academic workspace','Track courses, assessments, degree milestones and the work needed for each deadline.'],
 ['04','Grow','Career workspace','Organize roles, source requirements, selected CV drafts, interview preparation and follow-ups.'],
 ['05','Create','Knowledge vault','Link notes, documents, research sources and project context in a private workspace.'],
 ['06','Review','Analytics and finance','Review progress, project activity and manually recorded budgets inside the private workspace.']
]
export function visitorView(openAdmin,denied=false){
 document.title='LifeOS · Public overview'
 const app=document.querySelector('#app')
 app.innerHTML=`<div class="visitor-shell">
 <a class="demo-skip" href="#public-main">Skip to content</a>
 <header id="public" class="visitor-header"><a class="identity" href="#public"><img src="orbit.svg" alt="" width="34" height="34">LifeOS<small>WORKSPACE</small></a>
 <nav class="demo-nav" aria-label="Product sections"><a href="#tour">Product tour</a><a href="#features">Features</a><a href="#architecture">Architecture</a></nav>
 <span class="visitor-badge"><span class="demo-dot" aria-hidden="true"></span>Public view · Read only</span><button type="button" data-admin class="primary">Admin sign in</button></header>
 <main id="public-main" class="visitor-main" tabindex="-1">
 <section class="visitor-hero" aria-labelledby="public-title">
 <div class="demo-hero-copy"><div class="demo-kicker"><span>✳</span> RESEARCH-FIRST PERSONAL OPERATING SYSTEM</div>
 <h1 id="public-title">Make room for<br>what matters.</h1>
 <p>One private workspace for turning ambitious research, academic and career work into organized, traceable progress.</p>
 <div class="demo-hero-actions"><a class="demo-cta" href="#tour">Explore the synthetic demo <span aria-hidden="true">↓</span></a><a class="demo-secondary" href="#architecture">How it works <span aria-hidden="true">↗</span></a></div>
 <p class="demo-hero-note"><span aria-hidden="true">◉</span> Public visitors see an illustrative product tour. Private records stay behind verified administrator access.</p></div>
 <div class="demo-hero-preview" aria-label="Illustration of the research lifecycle">
 <div class="demo-preview-top"><span class="demo-dot" aria-hidden="true"></span><span>RESEARCH MISSION CONTROL</span><span class="demo-state">Illustrative</span></div>
 <div class="demo-preview-title"><small>From question to manuscript</small><h2>Plan. Prove. Publish.</h2></div>
 <ol class="demo-preview-list"><li><span class="demo-preview-number">01</span><div><b>Research question</b><small>Define what can be tested</small></div><span>Plan</span></li>
 <li><span class="demo-preview-number">02</span><div><b>Evidence &amp; sources</b><small>Capture provenance</small></div><span>Review</span></li>
 <li><span class="demo-preview-number">03</span><div><b>Experiment</b><small>Record configuration and artifacts</small></div><span>Run</span></li>
 <li><span class="demo-preview-number">04</span><div><b>Results &amp; writing</b><small>Verify before making a claim</small></div><span>Verify</span></li></ol>
 <div class="demo-preview-bottom">Evidence-aware workflow · Synthetic illustration</div></div></section>
 ${denied?'<p role="status" class="visitor-denied">This account does not have administrator access. You are in the public view.</p>':''}
 <section id="tour" class="demo-section" aria-labelledby="tour-title"><div class="demo-section-head"><div><div class="overline">Signature feature / interactive public tour</div><h2 id="tour-title">Follow the research workflow.</h2><p>Select any stage to explore how a study moves from a question to a manuscript. This walkthrough is fictional, not a live research project.</p></div><span class="demo-label">Synthetic example · No results</span></div>
 ${renderDemo()}</section>
 <section id="features" class="demo-section" aria-labelledby="features-title"><div class="demo-section-head"><div><div class="overline">Connected workspaces</div><h2 id="features-title">Everything has a place.</h2><p>The same private workspace connects daily execution, the research lifecycle, study and career preparation.</p></div></div>
 <div class="visitor-grid">${features.map(([num,suite,name,description])=>`<article class="panel demo-feature"><div class="demo-feature-top"><span class="overline">${suite}</span><span class="demo-feature-index">${num}</span></div><h3>${name}</h3><p>${description}</p></article>`).join('')}</div></section>
 <section id="architecture" class="demo-section" aria-labelledby="architecture-title"><div class="demo-section-head"><div><div class="overline">Security by separation</div><h2 id="architecture-title">Designed to keep private work private.</h2><p>The public experience is separate from the authenticated workspace. The demo does not need a database connection, user account or real project data.</p></div></div>
 <div class="demo-architecture" aria-label="Conceptual LifeOS architecture"><article class="demo-layer demo-layer-public"><div class="overline">01 / Public layer</div><h3>Static product tour</h3><p>Synthetic, read-only walkthrough. No private data requests.</p><span class="demo-state">Public</span></article><div class="demo-boundary" aria-hidden="true"><span>→</span><small>Sign-in</small></div>
 <article class="demo-layer"><div class="overline">02 / Access layer</div><h3>Verified administrator</h3><p>Explicit sign-in and administrator authorization before private tools load.</p><span class="demo-state">Restricted</span></article><div class="demo-boundary" aria-hidden="true"><span>→</span><small>Authorized</small></div>
 <article class="demo-layer"><div class="overline">03 / Data layer</div><h3>Private workspace</h3><p>Supabase holds records and documents; server-side access policies protect them.</p><span class="demo-state">Private</span></article></div>
 <div class="demo-privacy-grid"><article><h3>Evidence matters</h3><p>Portfolio counts reflect confirmed research records. The public tour never displays those records or actual results.</p></article><article><h3>Owner stays in control</h3><p>Review drafts and integrations before taking action. Encrypted backup and restore protect private workspace exports.</p></article></div>
 </section>
 <section class="demo-offline" aria-labelledby="offline-title"><div><div class="overline">Optional / browser support</div><h2 id="offline-title">Public offline overview</h2><p>Allow this browser to retain a limited public fallback. Private workspace access always needs internet; no private records, API responses or credentials are cached.</p></div><div class="demo-offline-actions"><button type="button" data-offline-enable>Enable public offline overview</button><button type="button" data-offline-remove>Remove offline overview</button><p role="status" data-offline-status aria-live="polite"></p></div></section>
 <footer class="visitor-footer"><div class="demo-footer-top"><span class="identity"><img src="orbit.svg" alt="" width="30" height="30">LifeOS</span><span>Research. Learning. Execution.</span><a href="#public">Back to top ↑</a></div><p>Public product overview · No personal records, files, account details or financial information are displayed. All example content is synthetic.</p></footer></main></div>`
 document.querySelector('[data-admin]').onclick=openAdmin
 bindDemo(app)
 // Opt-in only. Just visiting this page never registers a service worker.
 const enable=app.querySelector?.('[data-offline-enable]'),remove=app.querySelector?.('[data-offline-remove]'),status=app.querySelector?.('[data-offline-status]')
 if(enable&&remove&&status){
  function busy(value){enable.disabled=value;remove.disabled=value}
  enable.onclick=async()=>{
   busy(true);status.textContent='Registering public offline overview…'
   try{await registerPublicShell();status.textContent='Public offline overview enabled and cached. Private workspace always needs internet.'}
   catch(error){status.textContent=error.message||'Unable to enable the public offline overview.'}
   finally{busy(false)}
  }
  remove.onclick=async()=>{
   busy(true)
   try{const removed=await removePublicShell();status.textContent=removed?'Public offline overview removed.':'No compatible offline overview to remove.'}
   catch(error){status.textContent=error.message||'Unable to remove the public offline overview.'}
   finally{busy(false)}
  }
 }
}
