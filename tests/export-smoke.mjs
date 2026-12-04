import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const page = name => readFileSync(new URL('../out/'+name+'.html',import.meta.url),'utf8');
const text = html => html.replace(/<[^>]+>/g,' ').replace(/&amp;/g,'&');
test('exported homepage contains the latest blog and all groups',()=>{
  const html=page('index');
  assert.match(html,/October 2026/);
  assert.match(html,/first concept review/);
  assert.match(html,/concept-review-2026/);
  for(const group of ['Board','Business','Marketing','Logistics','Aero & Composites','Mechanical','Electrical','Software'])assert.ok(text(html).includes(group),group);
});
test('exported team has the corrected role, current groups and Oliver',()=>{
  const html=page('team');
  for(const value of ['Business','Aero & Composites','Technical Leader','Oliver Vanem'])assert.ok(text(html).includes(value),value);
});
test('exported About records participation and recruitment offers generic memberships',()=>{
  assert.match(text(page('about')),/participated in iESC in September 2026/);
  const html=text(page('join'));
  for(const group of ['Board','Business','Marketing','Logistics','Aero & Composites','Mechanical','Electrical','Software'])assert.ok(html.includes(group+' Member'),group);
  assert.doesNotMatch(html,/Finance Member|Group Leader Chassis|Battery Electrical Engineer/);
});

test('the build exports robots.txt and a sitemap of www addresses that all have a page',()=>{
  const file=name=>readFileSync(new URL('../out/'+name,import.meta.url),'utf8');
  const robots=file('robots.txt');
  assert.doesNotMatch(robots,/^Disallow: \/./m,'hidden pages use noindex, not Disallow');
  assert.match(robots,/^Sitemap: https:\/\/www\.nordlysntnu\.no\/sitemap\.xml$/m);
  const xml=file('sitemap.xml');
  assert.match(xml,/^<\?xml version="1\.0" encoding="UTF-8"\?>\n<urlset xmlns="http:\/\/www\.sitemaps\.org\/schemas\/sitemap\/0\.9">/);
  const urls=[...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].map(match=>match[1]);
  assert.ok(urls.includes('https://www.nordlysntnu.no/')&&urls.includes('https://www.nordlysntnu.no/blog'));
  for(const url of urls){
    assert.match(url,/^https:\/\/www\.nordlysntnu\.no\/([a-z0-9-]+(\/[a-z0-9-]+)*)?$/,url);
    const route=new URL(url).pathname.slice(1)||'index';
    assert.doesNotThrow(()=>page(route),url);
    assert.doesNotMatch(page(route),/<meta name="robots" content="[^"]*noindex/,url+' is in the sitemap but has noindex');
    assert.ok(!['adopt/diploma','cv','memberlogin','404'].includes(route),url);
  }
});

test('exported blog includes concept review and both original photographs',()=>{
  const html=page('blog');
  assert.match(html,/first concept review/);
  assert.match(html,/October 2026/);
  assert.match(html,/concept-review-2026\/01-concept-review\.jpg/);
  assert.match(html,/concept-review-2026\/02-presentations\.jpg/);
});
