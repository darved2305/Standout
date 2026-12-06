import assert from 'node:assert/strict'
import { test } from 'node:test'
import { boardJobs, httpsUrl, boardMatches, boardSlugs, fromYcOss, postedAt, ycCompanyDetails, ycJobs, ycPageProps } from './sources.ts'

const now = Date.parse('2026-12-06T12:00:00Z')

test('relative and absolute posting dates', () => {
  assert.equal(postedAt('3 days', now), '2026-12-03T12:00:00.000Z')
  assert.equal(postedAt('about 1 hour', now), '2026-12-06T11:00:00.000Z')
  assert.equal(postedAt('over 2 years', now), new Date(now - 2 * 365 * 86400e3).toISOString())
  assert.equal(postedAt('a month', now), new Date(now - 30 * 86400e3).toISOString())
  assert.equal(postedAt('2026-11-01T10:00:00Z', now), '2026-11-01T10:00:00.000Z')
  assert.equal(postedAt('soon', now), null)
  assert.equal(postedAt(42, now), null)
})

test('yc-oss rows: Indian companies only, statuses mapped, bad slugs dropped', () => {
  const base = { id: 1, name: 'Clear', slug: 'cleartax', website: 'clear.in', regions: ['India', 'South Asia'], status: 'Active', team_size: 900, isHiring: true, industries: ['Fintech'], tags: [] }
  const row = fromYcOss(base)!
  assert.deepEqual([row.slug, row.website, row.domain, row.status, row.team_size], ['cleartax', 'https://clear.in/', 'clear.in', 'active', 900])
  assert.equal(fromYcOss({ ...base, regions: ['United States of America'], all_locations: 'San Francisco, CA, USA' }), null)
  assert.equal(fromYcOss({ ...base, status: 'Acquired' })!.status, 'acquired')
  assert.equal(fromYcOss({ ...base, slug: '../etc' }), null)
  assert.equal(fromYcOss({ ...base, regions: [], all_locations: 'Pune, MH, India' })!.slug, 'cleartax')
})

test('YC page data: founders and jobs, with entities decoded', () => {
  const page = { props: {
    company: { logo_url: 'https://bookface/logo.png', city: 'Bengaluru', year_founded: 2014, founders: [
      { user_id: 28, full_name: 'Asha & Co', title: 'CEO', is_active: true, linkedin_url: 'https://www.linkedin.com/in/asha', avatar_thumb_url: 'javascript:alert(1)' },
      { user_id: 29, full_name: 'Gone Founder', is_active: false },
    ] },
    jobPostings: [{ id: 7, title: 'Backend Engineer', url: '/companies/x/jobs/7', location: 'Bengaluru / Remote', salaryRange: '₹15L - ₹25L', skills: ['Go', { name: 'SQL' }], createdAt: '1 day', type: 'fulltime' }],
  } }
  const html = `<div data-page="${JSON.stringify(page).replace(/&/g, '&amp;').replace(/"/g, '&quot;')}"></div>`
  const props = ycPageProps(html)!
  const details = ycCompanyDetails(props)
  assert.equal(details.founders.length, 1)
  assert.equal(details.founders[0].full_name, 'Asha & Co')
  assert.equal(details.founders[0].avatar_url, null, 'non-web links are dropped')
  const jobs = ycJobs(props, 'https://www.ycombinator.com/companies/x')
  assert.deepEqual([jobs[0].url, jobs[0].remote, jobs[0].skills], ['https://www.ycombinator.com/companies/x/jobs/7', true, ['Go', 'SQL']])
  assert.equal(ycPageProps('<html>no data</html>'), null)
  assert.equal(ycPageProps('<div data-page="{broken"></div>'), null)
})

test('company job boards must be Indian to be attached', () => {
  const greenhouse = boardJobs('greenhouse', { jobs: [{ id: 1, title: 'SDE II', absolute_url: 'https://boards.greenhouse.io/x/jobs/1', location: { name: 'Bengaluru, India' }, updated_at: '2026-12-01T00:00:00Z' }] })
  assert.equal(boardMatches(greenhouse), true)
  const foreign = boardJobs('lever', [{ id: 'a', text: 'Engineer', hostedUrl: 'https://jobs.lever.co/x/a', categories: { location: 'Austin, TX' } }])
  assert.equal(boardMatches(foreign), false)
  assert.deepEqual(boardJobs('ashby', { jobs: [{ id: 'z', title: 'Hidden', jobUrl: 'https://jobs.ashbyhq.com/x/z', isListed: false }] }), [])
  assert.deepEqual(boardJobs('greenhouse', 'garbage'), [])
  assert.deepEqual(boardSlugs('cashfree-payments', 'cashfree.com'), ['cashfree-payments', 'cashfreepayments', 'cashfree'])
})

test('URLs: only real https hosts are kept; YC placeholder logos are dropped', () => {
  assert.equal(httpsUrl('http://example.com/a'), 'https://example.com/a')
  assert.equal(httpsUrl('example.com'), 'https://example.com/')
  assert.equal(httpsUrl('https://company/thumb/missing.png'), null)
  assert.equal(httpsUrl('https://logos/medium/missing.png'), null)
  assert.equal(httpsUrl('https://bookface-images.s3.amazonaws.com/small_logos/x.png'), 'https://bookface-images.s3.amazonaws.com/small_logos/x.png')
  assert.equal(httpsUrl('https://cdn.example.com/images/missing.png'), null)
  for (const bad of ['javascript:alert(1)', 'data:text/html,hi', 'ftp://x.com/a', '', '   ', null, undefined, 5]) assert.equal(httpsUrl(bad), null)
})
