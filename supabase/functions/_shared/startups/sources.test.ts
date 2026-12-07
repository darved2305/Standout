import assert from 'node:assert/strict'
import { test } from 'node:test'
import { boardJobs, httpsUrl, iconFromHtml, imageUrl, boardMatches, boardSlugs, fromYcOss, postedAt, ycCompanyDetails, ycJobs, ycPageProps } from './sources.ts'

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

test('image URLs lose the expiring S3 signature and keep everything else', () => {
  const signed = 'https://bookface-images.s3.us-west-2.amazonaws.com/logos/a.png?X-Amz-Algorithm=AWS4-HMAC-SHA256&X-Amz-Signature=abc'
  assert.equal(imageUrl(signed), 'https://bookface-images.s3.us-west-2.amazonaws.com/logos/a.png')
  assert.equal(imageUrl('https://cdn.example.com/a.png?v=2'), 'https://cdn.example.com/a.png?v=2')
  assert.equal(imageUrl('https://company/thumb/missing.png'), null)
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

import { readFileSync } from 'node:fs'
import { atsFromHtml, parsePortfolioPage, personKey, portfolioSlugs } from './sources.ts'

test('Peak XV company page (a real saved page): name, website, sector, region and founders with LinkedIn links', () => {
  const page = parsePortfolioPage(readFileSync(new URL('./fixtures/peakxv-1mg.html', import.meta.url), 'utf8'), '1mg')!
  assert.equal(page.name, '1mg')
  assert.equal(page.website, 'https://www.1mg.com/')
  assert.equal(page.domain, '1mg.com')
  assert.equal(page.industry, 'Consumer')
  assert.equal(page.year_founded, 2015)
  assert.deepEqual(page.regions, ['India'])
  assert.match(page.description ?? '', /^Indian online pharmacy/)
  assert.deepEqual(page.founders.map((f) => f.full_name), ['Prashant Tandon', 'Gaurav Agarwal'])
  assert.match(page.founders[0].linkedin_url ?? '', /^https:\/\/www\.linkedin\.com\/in\/prashant-tandon/)
  assert.doesNotMatch(page.founders[0].linkedin_url ?? '', /\?/, 'tracking parameters are dropped')
  assert.equal(page.founders[0].source_id, 'peakxv:prashant-tandon')
})

test('pages that are not company pages are refused, and the sitemap yields unique slugs', () => {
  assert.equal(parsePortfolioPage('<html>nothing</html>', 'x'), null)
  assert.equal(parsePortfolioPage('<main><header><h1></h1></header></main>', 'x'), null)
  const xml = '<loc>https://www.peakxv.com/companies/1mg</loc><loc>https://www.peakxv.com/companies/1mg</loc><loc>https://www.peakxv.com/companies/zomato</loc><loc>https://www.peakxv.com/news/x</loc><loc>https://www.peakxv.com/companies/../etc</loc>'
  assert.deepEqual(portfolioSlugs(xml), ['1mg', 'zomato'])
})

test('the same person is recognised across sources', () => {
  assert.equal(personKey('Dr. Neerav  Jain'), personKey('neerav jain'))
  assert.equal(personKey('José Álvarez'), personKey('Jose Alvarez'))
  assert.notEqual(personKey('Asha Rao'), personKey('Asha Rao Iyer'))
})

test('career boards linked from a homepage give exact slugs', () => {
  const html = `<a href="https://boards.greenhouse.io/acme">Jobs</a><a href="https://job-boards.greenhouse.io/embed/job_board?for=acme2">x</a>
    <a href="https://jobs.lever.co/acme-labs/abc">Lever</a><a href="https://jobs.ashbyhq.com/AcmeInc">Ashby</a><a href="https://careers.smartrecruiters.com/AcmeCorp">sr</a>
    <a href="https://boards.greenhouse.io/embed/job_board/js?for=acme">dup</a><a href="https://example.com/lever.co/nope">no</a>`
  assert.deepEqual(atsFromHtml(html), [
    { provider: 'greenhouse', slug: 'acme' }, { provider: 'greenhouse', slug: 'acme2' }, { provider: 'lever', slug: 'acme-labs' },
    { provider: 'ashby', slug: 'AcmeInc' }, { provider: 'smartrecruiters', slug: 'AcmeCorp' },
  ])
  assert.deepEqual(atsFromHtml('<p>no boards here</p>'), [])
})

import { parseStellarisPage, portfolioSources, stellarisSlugs } from './sources.ts'

test('Stellaris company page (a real saved page): name, sector, website and founders', () => {
  const page = parseStellarisPage(readFileSync(new URL('./fixtures/stellaris-arrowhead.html', import.meta.url), 'utf8'), 'arrowhead')!
  assert.equal(page.name, 'Arrowhead')
  assert.equal(page.industry, 'AI')
  assert.equal(page.website, 'https://www.arrowhead.ai/')
  assert.equal(page.domain, 'arrowhead.ai')
  assert.equal(page.description, "Voice AI for India's BFSI sector")
  assert.equal(page.stage, 'Seed')
  assert.deepEqual(page.regions, ['India'])
  assert.deepEqual(page.founders.map((f) => f.full_name), ['Devyani Gupta', 'Vengadanathan Srinivasan'], 'Stellaris’s own team and co-investors are not founders')
  assert.equal(page.founders[0].source_id, 'stellaris:devyani-gupta')
  assert.match(page.linkedin_url ?? '', /linkedin\.com\/company\/arrowheadapp/)
})

test('Stellaris pages without a founders block, or that are not companies, are handled', () => {
  const bare = '<h1 class="x">Solo</h1><div>Fintech</div><a aria-label="company website" href="https://solo.example">x</a><div>A tagline here</div>'
  const page = parseStellarisPage(bare, 'solo')!
  assert.deepEqual(page.founders, [])
  assert.equal(page.name, 'Solo')
  assert.equal(parseStellarisPage('<html>no heading</html>', 'x'), null)
  assert.deepEqual(stellarisSlugs('<loc>https://www.stellarisvp.com/portfolio/a-b</loc><loc>https://www.stellarisvp.com/portfolio</loc><loc>https://www.stellarisvp.com/team/x</loc>'), ['a-b'])
  assert.deepEqual(Object.keys(portfolioSources), ['peakxv', 'stellaris'])
})

test('a founder listed twice on one page is kept once', () => {
  const page = '<h1>Twice</h1><div>Fintech</div><div>Tagline here</div><div>Founder</div><div>Asha Rao</div><div>Asha Rao</div><div>PARTNERED</div><div>2024</div>'
  assert.deepEqual(parseStellarisPage(page, 'twice')!.founders.map((f) => f.full_name), ['Asha Rao'])
})

test('a site\'s own icon: touch icon first, relative links resolved, SVG and missing icons skipped', () => {
  const page = 'https://acme.in/'
  assert.equal(iconFromHtml('<link rel="icon" href="/f.png"><link rel="apple-touch-icon" href="/touch.png">', page), 'https://acme.in/touch.png')
  assert.equal(iconFromHtml('<link href="//cdn.acme.in/f.ico" rel="shortcut icon">', page), 'https://cdn.acme.in/f.ico')
  assert.equal(iconFromHtml('<link rel="icon" href="/logo.svg"><meta property="og:image" content="https://acme.in/share.png">', page), 'https://acme.in/share.png')
  assert.equal(iconFromHtml('<html><title>x</title></html>', page), null)
})
