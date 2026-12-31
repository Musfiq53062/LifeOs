// Money is stored as canonical decimal text. Calculations stay in minor units.
import {currencies} from './preferences.js'
const precision = currency => currency === 'JPY' ? 0 : currency === 'KWD' ? 3 : 2
const normalize = text => String(text || '').trim().toLowerCase()

export function minor(value, currency = 'BDT') {
  const [whole, fraction = ''] = String(value).trim().split('.')
  const places = precision(currency)
  if (!/^\d{1,16}(\.\d+)?$/.test(String(value).trim()) || fraction.length > places) {
    throw new RangeError('Use up to 16 digits and ' + places + ' decimal places.')
  }
  return BigInt(whole + fraction.padEnd(places, '0'))
}

function decimal(amount, currency) {
  const places = precision(currency)
  const digits = (amount < 0n ? -amount : amount).toString().padStart(places + 1, '0')
  return places ? digits.slice(0, -places) + '.' + digits.slice(-places) : digits
}

export function money(amount, currency = 'BDT') {
  const [whole, fraction] = decimal(amount, currency).split('.')
  return (amount < 0n ? '−' : '') + currency + ' ' + BigInt(whole).toLocaleString('en-US')
    + (fraction ? '.' + fraction : '')
}

export function summarize(rows, month, currency = 'BDT') {
  const balances = new Map(), byCategory = new Map(), transactions = []
  let income = 0n, expense = 0n
  function add(map, key, amount) {
    map.set(key, (map.get(key) || 0n) + amount)
  }
  for (const row of rows) {
    if (row.type !== 'Transaction' || row.currency !== currency || row.date.slice(0, 7) > month) continue
    const current = row.date.startsWith(month)
    if (current) transactions.push(row)
    if (row.voidedAt) continue
    const amount = minor(row.amount, currency)
    add(balances, row.account, row.kind === 'Income' ? amount : -amount)
    if (row.kind === 'Transfer') add(balances, row.destination, amount)
    if (!current) continue
    if (row.kind === 'Income') income += amount
    if (row.kind === 'Expense') {
      expense += amount
      add(byCategory, normalize(row.category), amount)
    }
  }
  transactions.sort((a,b) => b.date.localeCompare(a.date))
  return {income, expense, net: income - expense, balances, byCategory, transactions}
}

export function duplicate(rows, candidate) {
  return rows.some(row => row.type === 'Transaction' && !row.voidedAt &&
    ['currency','account','destination','date','kind','title'].every(
      key => normalize(row[key]) === normalize(candidate[key])
    ) && minor(row.amount,row.currency)===minor(candidate.amount,candidate.currency))
}

let month, selected, filterAccount
export function locate(row){
  if(row.currency)selected=row.currency
  if(row.date)month=row.date.slice(0,7)
  filterAccount=''
}
export function reveal(row){
  if(!row.id)return
  const node=document.querySelector('[data-finance="'+CSS.escape(row.id)+'"]')
  if(!node)return
  if(node.matches('details'))node.open=true
  node.classList.add('located')
  node.scrollIntoView({block:'center'})
  node.querySelector('summary,button')?.focus({preventScroll:true})
}
export function render(ctx) {
  const { rows, settings, today, button, refresh, form, esc, save } = ctx
  month ||= today.slice(0, 7)
  const accounts = rows.filter(r => r.type === 'Account' && currencies.includes(r.currency))
  const preferred = currencies.includes(settings.currency) ? settings.currency : 'BDT'
  const available = [...new Set([preferred, ...accounts.map(a => a.currency)])]
  const currency = available.includes(selected) ? selected : preferred
  const wallets = accounts.filter(a => a.currency === currency)
  const name = id => esc(wallets.find(a => a.id === id)?.title || 'Unknown account')
  const options = wallets.map(a => [a.id, a.title])
  const report = summarize(rows, month, currency)
  if (!wallets.some(a => a.id === filterAccount)) filterAccount = ''
  const ledger = report.transactions.filter(r => !filterAccount || [r.account,r.destination].includes(filterAccount))
  const fmt = n => money(n, currency)
  const amount = {key:'amount', label:'Amount (' + currency + ')', type:'text', required:true, placeholder:decimal(0n,currency)}
  const account = {key:'account', label:'Account', type:'select', options, required:true}
  const category = {key:'category', label:'Category', type:'text', required:true}
  const withinMonth = month === today.slice(0,7) ? today : month + '-01'
  const date = {key:'date', label:'Date', type:'date', required:true}
  const ofType = type => rows.filter(r => r.type === type && r.currency === currency)
  function validateAmount(row) {
    try {
      if (minor(row.amount, currency) <= 0n) return 'Enter an amount greater than zero.'
    } catch (error) { return error.message }
  }
  function editAccount(row = {currency}) {
    form('Account', row, row.id ? [] : [{key:'currency', label:'Currency', type:'select', options:currencies, required:true}], {
      noDelete: rows.some(r => row.id && (r.account === row.id || r.destination === row.id)),
      validate: r => accounts.some(a => a.id !== r.id && a.currency === r.currency && normalize(a.title) === normalize(r.title))
        ? 'Choose a different account name.' : '',
      submit: async r => { selected = r.currency; await save(r) }
    })
  }
  function post(kind, template) {
    const defaults = { currency, kind, date:withinMonth, account:wallets[0].id }
    if (template) Object.assign(defaults, {title:template.title, amount:template.amount, category:template.category, account:template.account, subscription:template.id})
    const fields = [date, amount, account, kind === 'Transfer'
      ? {...account, key:'destination', label:'To account'} : category]
    form('Transaction', defaults, fields, {
      extra: '<p class="muted">' + kind + ' · Saved entries can be voided. The original record stays in your history.</p>',
      validate: r => {
        const error = validateAmount(r)
        if (error) return error
        if (r.account === r.destination) return 'Choose two different accounts.'
        if (duplicate(rows, {...r, amount:decimal(minor(r.amount,currency),currency)})) return 'This entry already exists. Use a distinct title for a separate payment.'
        if (template && posted(template,r.date.slice(0,7))) return 'Already posted for this month.'
      },
      submit: async r => {
        filterAccount = ''
        month = r.date.slice(0,7)
        await save({...r, amount:decimal(minor(r.amount,currency),currency), recordedAt:new Date().toISOString()})
      }
    })
  }
  function editPlan(type, row = {currency, date:type === 'Subscription' ? '' : withinMonth}) {
    const fields = type === 'Budget' ? [{...date,label:'Any date in the budget month'},category]
      : type === 'SavingsGoal' ? [account,{...date,label:'Target date'}] : [account,category]
    if (type === 'Subscription') fields.push({key:'kind',label:'Entry type',type:'select',options:['Expense','Income'],required:true})
    form(type, row, [amount, ...fields], {
      validate: r => {
        if (type === 'Budget' && ofType(type).some(b => b.id !== r.id &&
          b.date.slice(0,7) === r.date.slice(0,7) && normalize(b.category) === normalize(r.category))) return 'This category already has a budget for the month.'
        return validateAmount(r)
      }
    })
  }
  const posted = (template,m) => ofType('Transaction').some(r => !r.voidedAt && r.subscription === template.id && r.date.startsWith(m))
  function move(delta) {
    const d = new Date(month + '-01T00:00:00Z')
    d.setUTCMonth(d.getUTCMonth() + delta)
    month = d.toISOString().slice(0,7)
    refresh()
  }
  function entry(r) {
    const voidEntry = async () => {
      if (!confirm('Void this entry and recalculate balances? The original will remain visible.')) return
      try { await save({...r, voidedAt:new Date().toISOString()}) }
      catch (error) { ctx.toast(error.message) }
    }
    return `<details data-finance="${esc(r.id)}" class="panel"><summary style="cursor:pointer">
      <strong>${esc(r.title)}</strong> · ${esc(r.kind)} · ${r.voidedAt ? '<s>' : ''}${fmt(minor(r.amount,currency))}${r.voidedAt ? '</s> · Voided' : ''}
      <br><small class="muted">${esc(r.date)} · ${name(r.account)} ${r.destination ? '→ ' + name(r.destination) : '· ' + esc(r.category)}</small>
      </summary><p>${esc(r.notes || '')}</p>
      <p class="muted">Recorded ${esc(r.recordedAt)}${r.voidedAt ? ' · Voided ' + esc(r.voidedAt) : ''}</p>
      ${r.voidedAt ? '' : button('Void entry',voidEntry,'danger')}</details>`
  }
  function progress(row) {
    const budget = row.type === 'Budget'
    const used = (budget ? report.byCategory.get(normalize(row.category)) : report.balances.get(row.account)) || 0n
    const target = minor(row.amount,currency)
    const pct = used * 100n / target
    return `<div data-finance="${esc(row.id)}"><div class="row" style="flex-wrap:wrap">${button(row.title,() => editPlan(row.type,row))}
      <small>${budget ? esc(row.category) : name(row.account) + ' · ' + esc(row.date)}</small></div>
      <progress style="width:100%;accent-color:var(--accent)" aria-label="${esc(row.title)}" value="${pct < 0n ? 0 : pct > 100n ? 100 : pct}" max="100"></progress>
      <small>${fmt(used)} / ${fmt(target)} ${budget && used > target ? ' · Over budget' : ''}</small></div>`
  }
  const plans = [...ofType('Budget').filter(b => b.date.startsWith(month)), ...ofType('SavingsGoal')]
  const subscriptions = ofType('Subscription')
  return `<div class="stack" style="font-variant-numeric:tabular-nums;overflow-wrap:anywhere">
    <div class="row" style="flex-wrap:wrap">
      ${button('← Previous',()=>move(-1))}<strong>${month}</strong>${button('Next →',()=>move(1))}
      ${button('This month',()=>{ month=today.slice(0,7); refresh() })}
      ${available.map(c=>button(c,()=>{ selected=c; refresh() }, c === currency ? 'primary' : '')).join('')}
    </div>
    <section class="panel"><div class="spread" style="flex-wrap:wrap;gap:16px">
      ${[['Income',report.income],['Expenses',report.expense],['Net',report.net]].map(([label,n]) =>
        `<div><small class="muted">${label}</small><h3>${fmt(n)}</h3></div>`).join('')}
    </div><small class="muted">Monthly totals exclude transfers and voided entries.</small></section>
    ${report.byCategory.size ? `<details class="panel"><summary style="cursor:pointer">Spending by category</summary>
      ${[...report.byCategory].sort((a,b) => a[1] === b[1] ? 0 : a[1] > b[1] ? -1 : 1).map(([title,n]) =>
        `<div class="item"><span class="grow">${esc(title)}</span><span>${fmt(n)}</span><strong>${n*100n/report.expense}%</strong></div>`).join('')}
    </details>` : ''}
    <div class="grid">
      <section class="panel stack"><strong>Accounts · month end</strong>
        ${wallets.map(a=>`<div data-finance="${esc(a.id)}" class="spread" style="flex-wrap:wrap">${button(a.title,()=>editAccount(a))}<strong>${fmt(report.balances.get(a.id)||0n)}</strong></div>`).join('') || '<span class="muted">Create an account to start recording transactions.</span>'}
        ${button('+ Account',()=>editAccount(),wallets.length ? '' : 'primary')}
      </section>
      <section class="panel stack"><strong>Budgets & savings</strong>
        ${plans.map(progress).join('') || '<span class="muted">Track monthly category spending or save toward an account balance.</span>'}
        ${wallets.length ? '<div class="row">' + button('+ Budget',()=>editPlan('Budget')) + button('+ Goal',()=>editPlan('SavingsGoal')) + '</div>' : ''}
      </section>
    </div>
    ${wallets.length ? `<div class="row" style="flex-wrap:wrap"><h3 class="grow">Ledger</h3>
      ${button('+ Income',()=>post('Income'))}${button('+ Expense',()=>post('Expense'),'primary')}
      ${wallets.length > 1 ? button('Transfer',()=>post('Transfer')) : ''}</div>
      ${wallets.length > 1 ? `<div class="row">
        <small>Show entries for</small>
        ${[['','All accounts'],...options].map(([id,title]) => button(title,()=>{ filterAccount=id;refresh() }, filterAccount === id ? 'active' : '')).join('')}
      </div>` : ''}
      ${ledger.map(entry).join('') || '<div class="empty">No matching entries for this month.</div>'}
      <section class="panel stack"><div class="spread"><strong>Recurring entries</strong>${button('+ Subscription',()=>editPlan('Subscription'))}</div>
      <small class="muted">Review and post each monthly subscription or recurring payment manually.</small>
      ${subscriptions.map(s=>`<div data-finance="${esc(s.id)}" class="row" style="flex-wrap:wrap">${button(s.title,()=>editPlan('Subscription',s))} ${fmt(minor(s.amount,currency))} ${posted(s,month) ? 'Posted' : button('Post ' + (s.kind || 'Expense').toLowerCase(),()=>post(s.kind || 'Expense',s))}</div>`).join('')}
      </section>` : ''}
  </div>`
}

