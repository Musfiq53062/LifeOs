import test from 'node:test'
import assert from 'node:assert/strict'
import { minor, money, duplicate, summarize, render } from '../public/finance.js'

test('exact decimal amounts, including large values and nonstandard precision', () => {
  assert.equal(minor('0.10') + minor('0.20'), 30n)
  assert.equal(minor('9999999999999999.99'), 999999999999999999n)
  assert.equal(money(-12345n), '−BDT 123.45')
  assert.equal(money(minor('112','JPY'),'JPY'), 'JPY 112')
  assert.equal(money(minor('3.001','KWD'),'KWD'), 'KWD 3.001')
  for (const invalid of ['1.002','-1','+2','1e4','1.','NaN','1,000','']) assert.throws(() => minor(invalid))
})

const base = {type:'Transaction',title:'Lunch',date:'2026-12-17',currency:'BDT',account:'A',category:' Food ',kind:'Expense',amount:'10.20'}
test('monthly reports separate cash flow and balances, retain voids and exclude other currencies', () => {
  const rows = [
    {...base,kind:'Income',date:'2026-11-30',amount:'100'},
    {...base,kind:'Income',amount:'20'},
    {...base,kind:'Transfer',destination:'B',amount:'50'},
    base, {...base,voidedAt:'2026-12-18'}, {...base,currency:'USD'}, {...base,date:'2027-01-01'}
  ]
  const r = summarize(rows,'2026-12')
  assert.equal(r.income,2000n)
  assert.equal(r.expense,1020n)
  assert.equal(r.net,980n)
  assert.equal(r.balances.get('A'),5980n)
  assert.equal(r.balances.get('B'),5000n)
  assert.equal(r.byCategory.get('food'),1020n)
  assert.equal(r.transactions.length,4)
})

test('form blocks duplicate submissions and self transfers', async () => {
  const rows = [{type:'Account',currency:'BDT',id:'A',title:'Cash'}, {type:'Account',currency:'BDT',id:'B',title:'Bank'},base]
  let formOptions, saved
  const actions = new Map()
  render({rows,settings:{},today:base.date,esc:String,save:r=>{saved=r},
    form:(_type,_row,_fields,opts)=>{formOptions=opts},
    button:(label,fn)=>{actions.set(label,fn);return label}})
  actions.get('+ Expense')()
  assert.match(formOptions.validate({...base,title:' lunch ',amount:'010.2'}),/already exists/)
  assert.equal(duplicate([{...base,amount:'10.2'}],base),true)
  assert.equal(duplicate([{...base,voidedAt:'2026-12-18'}],base),false)
  actions.get('Transfer')()
  const transfer = {...base,kind:'Transfer',destination:'A',amount:'3.1'}
  assert.match(formOptions.validate(transfer),/different accounts/)
  transfer.destination='B'
  assert.ok(!formOptions.validate(transfer))
  await formOptions.submit(transfer)
  assert.equal(saved.amount,'3.10')
})

