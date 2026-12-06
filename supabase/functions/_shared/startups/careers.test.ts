import assert from 'node:assert/strict'
import { test } from 'node:test'
import { roleId, verifyRoles } from './careers.ts'
import { pageText } from './team.ts'

const html = `<h1>Careers at Acme</h1><p>We are hiring!</p>
<ul><li><h3>Senior Backend Engineer</h3><span>Bengaluru</span></li><li><h3>Product Designer</h3><span>Remote</span></li>
<li><h3>Sales Intern</h3><span>Delhi</span></li></ul><a>View all jobs</a><p>Life at Acme</p>`

test('roles on the page are kept with their locations; navigation text, invented roles and non-jobs are not', () => {
  const text = pageText(html)
  const kept = verifyRoles([
    { title: 'Senior Backend Engineer', location: 'Bengaluru', quote: 'Senior Backend Engineer Bengaluru' },
    { title: 'Product Designer', location: 'Remote', quote: 'Product Designer Remote' },
    { title: 'Sales Intern', location: null, quote: 'Sales Intern' },
    { title: 'View all jobs', location: null, quote: 'View all jobs' },
    { title: 'Careers', location: null, quote: 'Careers at Acme' },
    { title: 'Life at Acme', location: null, quote: 'Life at Acme' },
    { title: 'Chief Wizard Engineer', location: null, quote: 'Chief Wizard Engineer' },
    { title: 'Product Designer', location: 'Remote', quote: 'Product Designer Remote' },
    { title: 'Senior Backend Engineer', location: null, quote: 'Product Designer Remote' },
    { title: 42 as never, location: null, quote: null as never },
  ], text)
  assert.deepEqual(kept, [
    { title: 'Senior Backend Engineer', location: 'Bengaluru' }, { title: 'Product Designer', location: 'Remote' }, { title: 'Sales Intern', location: null },
  ])
})

test('an empty or role-free page yields nothing, and quotes cannot be longer than reason allows', () => {
  assert.deepEqual(verifyRoles([{ title: 'Software Engineer', location: null, quote: 'Software Engineer' }], ''), [])
  assert.deepEqual(verifyRoles([], 'anything'), [])
  const long = 'Software Engineer ' + 'x '.repeat(300)
  assert.deepEqual(verifyRoles([{ title: 'Software Engineer', location: null, quote: long }], long), [])
})

test('role ids are stable and ignore case and spacing', async () => {
  assert.equal(await roleId('Product  Designer', 'Remote'), await roleId('product designer', ' remote '))
  assert.notEqual(await roleId('Product Designer', 'Remote'), await roleId('Product Designer', 'Delhi'))
  assert.match(await roleId('x', null), /^[0-9a-f]{16}$/)
})
