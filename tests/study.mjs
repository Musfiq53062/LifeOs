import test from 'node:test'
import assert from 'node:assert/strict'
import { academicSummary, validateStudy, bibtex, readBib, render } from '../public/study.js'

test('weight grades by credit, count zero grades, skip missing results and reject mixed scales', () => {
  const courses = [{points: '4', credits: '3', scale: '4'}, {points: 0, credits: 1, scale: 4}, {points: '', credits: 2, scale: 4}]
  assert.deepEqual(academicSummary(courses), {cgpa: 3, credits: 6, gradedCredits: 4, scale: 4})
  assert.equal(academicSummary([...courses,{points: 5, credits: 2, scale: 5}]).cgpa, null)
  assert.equal(academicSummary([]).cgpa, null)
  assert.ok(validateStudy({type: 'Course', points: 5, scale: 4}, []))
})

test('preserve author, title, venue and DOI through BibTeX export and draft import', () => {
  const fields = {entry: 'inproceedings', title: 'A & B {C}', authors: 'A and B', venue: 'Conference', year: '2025', doi: '10.1234/a_b'}
  const paper = {id: '1', type: 'Paper', ...fields}
  assert.deepEqual(readBib(bibtex(paper)), fields)
  assert.equal(readBib('@article{k, title={broken}'), null)
  assert.equal(readBib('@article{k, title={Some {Title}}, year=2021}').title, 'Some {Title}')
  assert.ok(validateStudy({...paper, id: '2', doi: paper.doi.toUpperCase()}, [paper]))
  assert.equal(validateStudy(paper, [paper]), undefined)
})

test('interview action opens an event draft for the saved interview day', () => {
  const callbacks = {}
  const ctx = { page: 'Career', rows: [{type:'Application', title:'Intern', organization:'Team', interview:'2027-01-01', id:'1'}],
    esc: String, button(label, action) { callbacks[label] = action; return label },
    edit(type, data) { assert.equal(type,'Event'); assert.equal(data.date, '2027-01-01'); assert.equal(data.applicationId,'1') } }
  render(ctx)
  callbacks['Schedule interview']()
})
