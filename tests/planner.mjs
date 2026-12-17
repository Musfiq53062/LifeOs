import test from 'node:test'
import assert from 'node:assert/strict'
import {agenda, conflicts, editPlan, toggleTask, render} from '../public/planner.js'

const event = {type:'Event',id:'e',title:'Planning',date:'2026-12-29',time:'10:00',end:'11:00',repeat:'Weekly',until:'2027-01-05'}
test('recurrence respects first and last dates, including across years',()=>{
  for (const date of ['2026-12-22','2026-12-30','2027-01-12']) assert.deepEqual(agenda([event],date),[])
  assert.deepEqual(agenda([event],'2027-01-05'),[event])
  const monthly = {...event,repeat:'Monthly',until:''}
  assert.deepEqual(agenda([monthly],'2027-02-28'),[])
  assert.deepEqual(agenda([monthly],'2028-02-29'),[monthly])
})
test('adjacent events do not conflict',()=>{
  const next = {...event,id:'n',time:'11:00',end:'12:00'}
  assert.equal(conflicts([event,next]).size,0)
  assert.equal(conflicts([event,{...next,time:'10:59'}]).size,2)
})
test('repeat completion crosses leap day and blocking is enforced',async()=>{
  let result
  const ctx = {rows:[],save:r=>result=r,toast:()=>{}}
  const task = {type:'Task',date:'2028-02-28',repeat:'Daily'}
  await toggleTask(ctx,{...task,dependencyId:'open'})
  assert.equal(result,undefined)
  await toggleTask(ctx,task)
  assert.equal(result.date,'2028-02-29')
  assert.deepEqual(result.completions,['2028-02-28'])
})
test('editing rejects inverted times and circular dependencies',()=>{
  const ctx = {rows:[{type:'Task',id:'a',parentId:'b'}],settings:{},form:(_,row,fields,o)=>o.validate(row)}
  assert.ok(editPlan(ctx,'Event',{...event,end:'09:30'}))
  assert.ok(editPlan(ctx,'Task',{id:'b',dependencyId:'a'}))
})
test('planner views render on empty and populated workspaces',()=>{
  for(const page of ['Tasks','Calendar','Projects']) for(const rows of [[],[event,{type:'Task',title:'Task'},{type:'Project',title:'Project'}]]) {
    assert.ok(render({page,rows,today:event.date,settings:{timezone:'Asia/Dhaka'},button:String,esc:String}))
  }
})
