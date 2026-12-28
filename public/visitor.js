// The public page is entirely static. It never reads workspace records.
export function isAdminMember(member){
 return member?.is_admin===true&&member?.verified===true&&member?.status==='approved'
}
export function visitorView(openAdmin,denied=false){
 document.title='LifeOS · Public overview'
 document.querySelector('#app').innerHTML=`<div class="visitor-shell">
 <header class="visitor-header"><a class="identity" href="#public"><img src="orbit.svg" alt="" width="34" height="34">LifeOS</a><span class="visitor-badge">Public view · Read only</span><button type="button" data-admin class="primary">Admin sign in</button></header>
 <main class="visitor-main"><section class="visitor-hero"><div class="overline">Personal operating system</div><h1>Make room for what matters.</h1><p>LifeOS brings planning, academic work, research, career development and personal projects into one organized workspace.</p><div class="visitor-privacy">Private workspace · Only the verified administrator can sign in to manage records. Visitors can explore this overview without an account.</div>${denied?'<p role="status" class="visitor-privacy">This account does not have administrator access. You are in the public view.</p>':''}</section>
 <section aria-label="Workspace overview" class="visitor-grid">
  <article class="panel"><div class="overline">01 · Plan</div><h2>Daily focus</h2><p>Organize tasks, projects, goals and calendar events in one place.</p></article>
  <article class="panel"><div class="overline">02 · Learn</div><h2>Academic workspace</h2><p>Track courses, assessments, grades and study priorities.</p></article>
  <article class="panel"><div class="overline">03 · Discover</div><h2>Research library</h2><p>Manage papers, datasets, experiments and reproducible research workflows.</p></article>
  <article class="panel"><div class="overline">04 · Grow</div><h2>Career workspace</h2><p>Organize roles, applications, interviews and selected résumé material.</p></article>
  <article class="panel"><div class="overline">05 · Create</div><h2>Projects and notes</h2><p>Keep project milestones, documents and knowledge linked together.</p></article>
  <article class="panel"><div class="overline">06 · Review</div><h2>Analytics and finance</h2><p>Review progress and manually tracked budgets inside the private workspace.</p></article>
 </section>
 <footer class="visitor-footer">LifeOS · Public product overview. No personal records, files, account details or financial information are displayed.</footer></main></div>`
 document.querySelector('[data-admin]').onclick=openAdmin
}
