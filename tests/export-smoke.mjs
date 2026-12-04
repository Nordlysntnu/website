import test from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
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

// #208, #211, #212: one title and description on every page, a www canonical link and a share card
// on public pages, and noindex without a canonical link on the pages kept out of search engines.
test('every exported page has one title, description and canonical address',()=>{
  const out=new URL('../out/',import.meta.url);
  const files=readdirSync(out,{recursive:true}).map(file=>file.replaceAll('\\','/')).filter(file=>file.endsWith('.html'));
  const hidden=['404','[group]','adopt/diploma','cv','memberlogin'];
  assert.ok(files.includes('index.html')&&files.includes('about.html'),'the site is exported');
  for(const file of files){
    const name=file.replace(/\.html$/,'');
    const head=readFileSync(new URL(file,out),'utf8').match(/<head>([\s\S]*?)<\/head>/)[1];
    const all=re=>[...head.matchAll(re)].map(match=>match[1]);
    const canonical=all(/<link rel="canonical" href="([^"]*)"/g);
    assert.equal(all(/<title[^>]*>([^<]*)<\/title>/g).length,1,`${file}: one title`);
    assert.doesNotMatch(all(/<title[^>]*>([^<]*)<\/title>/g)[0],/^Nordlys$/,`${file}: not just "Nordlys"`);
    assert.equal(all(/<meta name="description" content="([^"]*)"/g).length,1,`${file}: one description`);
    assert.equal(all(/<script type="application\/ld\+json"[^>]*>([\s\S]*?)<\/script>/g).length,name==='index'?1:0,`${file}: organisation data only on the home page`);
    if(hidden.includes(name)){
      assert.match(all(/<meta name="robots" content="([^"]*)"/g).join(),/^noindex/,`${file}: noindex`);
      assert.equal(canonical.length,0,`${file}: no canonical link`);
      continue;
    }
    assert.equal(all(/<meta name="robots" content="([^"]*)"/g).length,0,`${file}: indexed`);
    assert.equal(canonical.length,1,`${file}: one canonical link`);
    if(name.startsWith('blog/'))assert.ok(files.includes(canonical[0].replace(/^https:\/\/www\.nordlysntnu\.no\//,'')+'.html'),`${file}: canonical story ${canonical[0]} exists`);
    else assert.equal(canonical[0],'https://www.nordlysntnu.no/'+(name==='index'?'':name),`${file}: canonical address`);
    // A story without any photo has a card without a picture.
    for(const tag of ['og:title','og:description','og:url',...(name.startsWith('blog/')?[]:['og:image'])])assert.equal(all(new RegExp(`<meta property="${tag}" content="([^"]*)"`,'g')).length,1,`${file}: one ${tag}`);
    assert.equal(all(/<meta property="og:url" content="([^"]*)"/g)[0],canonical[0],`${file}: og:url is the canonical address`);
  }
  const data=JSON.parse(page('index').match(/<script type="application\/ld\+json"[^>]*>([\s\S]*?)<\/script>/)[1]);
  assert.equal(data.name,'Nordlys NTNU');
  assert.match(data.logo,/^https:\/\/www\.nordlysntnu\.no\/_next\/static\/media\/Logo\.[\w.-]+\.png$/);
});
