import test from 'node:test';
import assert from 'node:assert/strict';
import { runInNewContext } from 'node:vm';
import { startAnalytics } from '../src/lib/analytics.ts';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { parseHTML } from 'linkedom';
import { parse } from 'yaml';
import { downloadLink, trackingEnabled } from '../src/lib/download.ts';

const base = 'https://store.vector123.com';
const read = path => readFileSync(path, 'utf8');
const doc = path => parseHTML(read('dist' + path + 'index.html')).document;
const dir = 'src/content/apps/';
const products = readdirSync(dir).filter(file => file.endsWith('.yaml')).map(file => ({
  slug: file.slice(0, -5), ...parse(read(dir + file))
})).filter(p => p.visible);
const categories = [...new Set(products.map(p => p.category))];
const pages = ['/', '/zh-cn/'].flatMap(prefix => [
  prefix, prefix + 'privacy/', ...categories.map(id => prefix+'category/'+id+'/'),
  ...products.map(p => prefix + 'apps/' + p.slug + '/')
]);

test('First visits use the first supported browser language unless the visitor chose one', () => {
  function visit(languages, {path='/', language, saved, referrer=''} = {}) {
    const currentScript = doc(path).querySelector('head script[data-zh]');
    assert.ok(currentScript);
    let destination;
    runInNewContext(currentScript.textContent, {
      document: {currentScript, referrer},
      navigator: {languages, language},
      localStorage: {getItem: key => key === 'vector123-language' ? saved : null},
      location: {origin:base, search:'?from=web', hash:'#q=photo', replace:url => destination=url}
    });
    return destination;
  }
  assert.equal(visit(['zh-CN', 'en-US']), '/zh-cn/?from=web#q=photo');
  assert.equal(visit(['fr', 'ZH-Hant-TW', 'en']), '/zh-cn/?from=web#q=photo');
  assert.equal(visit([], {language:'zh'}), '/zh-cn/?from=web#q=photo');
  assert.equal(visit(['en-GB', 'zh']), undefined);
  assert.equal(visit(['fr', 'ja']), undefined);
  assert.equal(visit([]), undefined);
  assert.equal(visit(['zh'], {saved:'en'}), undefined);
  assert.equal(visit(['en'], {saved:'zh'}), '/zh-cn/?from=web#q=photo');
  assert.equal(visit(['zh'], {referrer:base+'/zh-cn/'}), undefined);
  for (const path of ['/category/tools/', '/apps/pose-camera/', '/privacy/']) {
    assert.equal(visit(['zh-CN'], {path}), '/zh-cn'+path+'?from=web#q=photo');
  }
  assert.equal(doc('/zh-cn/').querySelector('script[data-zh]'), null);
});

test('Root verification and advertising files are served byte for byte', async () => {
  for (const name of ['app-ads.txt','google2242dc9aee0b2b72.html']) {
    const bytes = readFileSync(name);
    assert.deepEqual(readFileSync('dist/'+name), bytes);
    if (process.env.PAGES_TEST_URL || process.env.PREVIEW_URL) {
      const res = await fetch(new URL('/'+name, process.env.PAGES_TEST_URL || process.env.PREVIEW_URL), {redirect:'error'});
      assert.equal(res.status, 200);
      assert.equal(res.headers.get('content-type').split(';')[0], name.endsWith('.txt')?'text/plain':'text/html');
      assert.deepEqual(Buffer.from(await res.arrayBuffer()), bytes);
    }
  }
});

test('Disabling tracking restores the exact direct link and removes the click marker', () => {
  for (const key of ['googlePlay','harmonyOS']) {
    const {url} = products.find(app=>app.platforms[key]).platforms[key];
    assert.deepEqual(downloadLink({key,url},'test','zh','sticky','store.vector123.com',false),{href:url});
  }
});

function checkDownload(link, app, store, lang, position) {
  // Linkedom's .href re-encodes percent signs. Inspect the actual rendered attribute.
  const href = link.getAttribute('href');
  const original = app.platforms[store].url;
  const {appSlug,store:storeName,position:placement} = link.dataset;
  if (!trackingEnabled) {
    assert.ok(!appSlug && !storeName && !placement);
    assert.equal(href, original);
    return;
  }
  assert.equal(appSlug,app.slug);
  assert.equal(storeName,store==='googlePlay'?'google_play':'appgallery');
  assert.equal(placement,position);
  const url = new URL(href);
  const channel = lang+'_'+position;
  const expected = {
    utm_source:'store.vector123.com', utm_medium:'referral',
    utm_campaign:'official_website_'+channel, utm_content:channel
  };
  if (store==='googlePlay') {
    assert.deepEqual(url.searchParams.getAll('referrer'),[new URLSearchParams(expected).toString()]);
    url.searchParams.delete('referrer');
  } else {
    for (const [key,value] of Object.entries(expected)) {
      assert.deepEqual(url.searchParams.getAll(key),[value]);
      url.searchParams.delete(key);
    }
  }
  assert.equal(url.href, original);
}

test('Pages serves localized 404s without canonical URLs or tracking', async () => {
  assert.equal(read('dist/_redirects').trim(), '/google2242dc9aee0b2b72.html /google2242dc9aee0b2b72 200');
  for (const prefix of ['/','/zh-cn/']) {
    const html = read('dist'+prefix+'404.html');
    const {document} = parseHTML(html);
    assert.equal(document.documentElement.lang, prefix==='/'?'en':'zh-CN');
    assert.equal(document.querySelector('meta[name=robots]').content,'noindex');
    assert.equal(document.querySelector('[rel=canonical], [data-ga4-id], #analytics-consent'),null);
    if (process.env.PAGES_TEST_URL) {
      const res = await fetch(new URL(prefix+'apps/__missing__/',process.env.PAGES_TEST_URL),{redirect:'error'});
      assert.equal(res.status,404);
      assert.equal(await res.text(),html);
    }
  }
});

function analyticsBrowser(document, url, initial) {
  const values = new Map([['vector123-analytics',initial]]);
  const listeners = {};
  return {
    document,location:{origin:url.origin,hostname:url.hostname,reloaded:false,reload(){this.reloaded=true}},
    localStorage: {getItem:key=>values.get(key), setItem:(key,value)=>values.set(key,value)},
    addEventListener:(name,fn)=>listeners[name]=fn, listeners
  };
}

test('Consent starts off, supports refusal and revocation, and only clears store cookies', () => {
  if (!trackingEnabled) return;
  for (const path of ['/privacy/','/zh-cn/privacy/']) {
    const document=doc(path);
    const cookies=[];
    Object.defineProperty(document,'cookie',{set:v=>cookies.push(v)});
    document.documentElement.dataset.ga4Id='G-TEST123456';
    const browser=analyticsBrowser(document,new URL(base+path));
    startAnalytics(browser);
    const panel=document.querySelector('#analytics-consent');
    assert.equal(panel.hidden,false);
    assert.equal(browser.dataLayer,undefined);
    assert.equal(cookies.length,0);
    panel.querySelector('[data-choice=denied]').click();
    assert.equal(browser.localStorage.getItem('vector123-analytics'),'denied');
    assert.equal(browser.dataLayer,undefined);
    assert.equal(document.querySelector('[data-ga4-loader]'),null);
    panel.querySelector('[data-choice=granted]').click();
    assert.equal(browser.localStorage.getItem('vector123-analytics'),'granted');
    assert.ok(document.querySelector('[data-ga4-loader]'));
    cookies.length=0;
    panel.querySelector('[data-choice=denied]').click();
    assert.equal(browser['ga-disable-G-TEST123456'],true);
    assert.equal(browser.location.reloaded,true);
    assert.deepEqual(cookies.map(v=>v.split('=')[0]),['v123store_ga','v123store_ga_TEST123456']);
    assert.ok(cookies.every(v=>v.includes('Max-Age=0; Path=/; Domain=store.vector123.com; Secure')));
  }
});

test('No analytics until opt-in, including when storage is blocked. Downloads stay direct.', () => {
  if (!trackingEnabled) return;
  const document=doc('/apps/'+products[0].slug+'/');
  document.documentElement.dataset.ga4Id='G-TEST123456';
  const browser=analyticsBrowser(document,new URL(base));
  Object.defineProperty(browser,'localStorage',{get(){throw Error('Blocked')}});
  const button=document.querySelector('#download a');
  const href=button.href;
  startAnalytics(browser);
  assert.equal(document.querySelector('#analytics-consent').hidden,false);
  document.querySelector('[data-choice=denied]').click();
  assert.equal(document.querySelector('#analytics-consent').hidden,true);
  button.click();
  assert.equal(button.href,href);
  assert.equal(browser.dataLayer,undefined);
});

test('Other tabs and restored pages respect changed consent', () => {
  if (!trackingEnabled) return;
  const document=doc('/');
  document.documentElement.dataset.ga4Id='G-TEST123456';
  const browser=analyticsBrowser(document,new URL(base),'denied');
  startAnalytics(browser);
  assert.equal(browser.dataLayer,undefined);
  browser.localStorage.setItem('vector123-analytics','granted');
  browser.listeners.storage({key:'vector123-analytics'});
  assert.equal(browser.dataLayer.filter(c=>c[0]==='event' && c[1]==='page_view').length,1);
  browser.localStorage.setItem('vector123-analytics','denied');
  browser.listeners.pageshow({persisted:true});
  assert.equal(browser['ga-disable-G-TEST123456'],true);
});

test('Local and preview pages never load GA4, including when serving a production build', () => {
  assert.ok(!existsSync('dist/store-click.txt'));
  for (const origin of ['http://127.0.0.1:4321','http://localhost:4321','https://vector123-store-live.pages.dev','https://preview.vector123-store-live.pages.dev',base]) {
    const document = doc('/');
    if (origin !== base) document.documentElement.dataset.ga4Id='G-TEST123456';
    else document.documentElement.removeAttribute('data-ga4-id');
    const browser=analyticsBrowser(document,new URL(origin),'granted');
    startAnalytics(browser);
    assert.equal(browser.dataLayer,undefined);
    assert.equal(document.querySelector('script[src*="googletagmanager.com"]'),null);
  }
});

test('Pages builds enable the store measurement ID only on main', {skip: process.env.CF_PAGES !== '1'}, () => {
  const expected = trackingEnabled && process.env.CF_PAGES_BRANCH === 'main' ? 'G-XDS9F8VCDW' : null;
  for (const path of pages) {
    assert.equal(doc(path).documentElement.getAttribute('data-ga4-id'),expected,path);
  }
});

test('GA4 queues one clean view and a single store_click per activation without navigating', () => {
  if (!trackingEnabled) return;
  const id='G-TEST123456';
  for (const path of pages) {
    // Linkedom creates an inert document, so this cannot load Google or contact a store.
    const document = doc(path);
    document.documentElement.dataset.ga4Id=id;
    Object.defineProperty(document,'referrer',{value:base+'/private/?q=hidden#secret'});
    const browser=analyticsBrowser(document,new URL(base+path+'?private=value#q=secret'),'granted');
    startAnalytics(browser);
    startAnalytics(browser);
    const loaders=document.querySelectorAll('script[data-ga4-loader]');
    assert.equal(loaders.length,1);
    assert.equal(loaders[0].src,'https://www.googletagmanager.com/gtag/js?id='+id);
    const commands=browser.dataLayer;
    const lang=path.startsWith('/zh-cn/')?'zh_cn':'en';
    const slug=path.match(/\/apps\/([^/]+)\//)?.[1];
    assert.equal(commands.length,6);
    assert.deepEqual([...commands[0]],['consent','default',{
      analytics_storage:'denied',ad_storage:'denied',ad_user_data:'denied',ad_personalization:'denied'
    }]);
    assert.deepEqual([...commands[1]],['consent','update',{analytics_storage:'granted'}]);
    const settings={
      cookie_domain:'store.vector123.com',cookie_prefix:'v123store',
      allow_google_signals:false,allow_ad_personalization_signals:false,
      send_page_view:false,page_location:base+path,page_referrer:base
    };
    // A config-only opt-out was too late for the first automatic page_view.
    assert.deepEqual([...commands[2]],['set',settings]);
    assert.equal(commands[3][0],'js');
    assert.deepEqual([...commands[4]],['config',id,settings]);
    assert.deepEqual([...commands[5]],['event','page_view',{
      send_to:id,page_language:lang,...(slug?{app_slug:slug}:{})
    }]);
    for (const link of document.querySelectorAll('#download a,#sticky a')) {
      const expected=['event','store_click',{
        send_to:id,app_slug:slug,store_name:link.href.includes('play.google.com')?'google_play':'appgallery',
        page_language:lang,button_position:link.closest('#sticky')?'sticky':'detail'
      }];
      for (const [type,button,cancelled,send] of [
        ['click',0,false,true],['auxclick',1,false,true],
        ['auxclick',2,false,false],['click',0,true,false]
      ]) {
        const before=commands.length;
        const event=new document.defaultView.Event(type,{bubbles:true,cancelable:true});
        event.button=button;
        if (cancelled) event.preventDefault();
        link.lastElementChild.dispatchEvent(event);
        assert.equal(event.defaultPrevented,cancelled);
        assert.equal(commands.length,before+Number(send));
        if (send) assert.deepEqual([...commands.at(-1)],expected);
      }
    }
    assert.doesNotMatch(JSON.stringify(commands),/private|secret|hidden|#q=/);
  }
});

test('Original detail footer, English-first policy and real store destinations', () => {
  const unique = new Set();
  for (const app of products) {
    assert.ok(Object.keys(app.platforms).length);
    for (const [store,info] of Object.entries(app.platforms)) {
      const domain = store==='googlePlay'?'https://play.google.com/store/apps/details':'https://appgallery.huawei.com/app/detail';
      assert.equal(info.url, domain+'?id='+info.package);
      assert.ok(!unique.has(info.url), info.url);
      unique.add(info.url);
      assert.equal(new URL(info.privacy).protocol, 'https:');
    }
    for (const prefix of ['/','/zh-cn/']) {
      const page=doc(prefix+'apps/'+app.slug+'/');
      const lang = prefix==='/'?'en':'zh_cn';
      const stores = ['googlePlay','harmonyOS'].filter(store=>app.platforms[store]);
      const buttons = [...page.querySelectorAll('#download a')];
      assert.equal(buttons.length,stores.length);
      buttons.forEach((link,i)=>checkDownload(link,app,stores[i],lang,'detail'));
      const sources=Object.values(app.platforms);
      const policy=sources.find(s=>s.privacyLang==='en') || sources.find(s=>s.privacyLang==='zh-CN');
      const links=page.querySelectorAll('article a[hreflang]');
      assert.equal(links.length, new Set(sources.map(s=>s.privacy)).size, app.slug);
      for (const [platform, source] of Object.entries(app.platforms)) {
        const link = [...links].find(a=>a.href===source.privacy);
        assert.ok(link,app.slug);
        assert.equal(link.closest('section'),page.querySelector('article > section:last-child'));
        if (links.length > 1) {
          assert.equal(link.getAttribute('hreflang'),source.privacyLang);
          assert.ok(link.textContent.includes(platform==='googlePlay'?'Android':'HarmonyOS'),app.slug);
        }
      }
      assert.equal(links[0].href,policy.privacy);
      assert.equal(links[0].getAttribute('hreflang'),policy.privacyLang);
      assert.equal(links[0].closest('section'),page.querySelector('article > section:last-child'));
      assert.doesNotMatch(page.querySelector('article').textContent,/App details & privacy|版本与隐私/);
      assert.equal(page.querySelectorAll('#sticky a').length,1);
      checkDownload(page.querySelector('#sticky a'),app,stores[0],lang,'sticky');
      const copy=app[prefix==='/'?'en':'zh'];
      assert.equal(page.querySelector('h1').textContent,copy.name);
      assert.equal(page.querySelector('article > section:first-of-type > p').textContent,copy.description);
      const headings=[...page.querySelectorAll('article h3')];
      assert.ok(headings.length>=4,app.slug);
      assert.deepEqual(headings.map(el=>el.textContent),copy.highlights.map(h=>h.title));
      assert.equal(new Set(headings.map(el=>el.textContent)).size,headings.length,app.slug);
      assert.deepEqual(headings.map(el=>el.nextElementSibling.textContent),copy.highlights.map(h=>h.description));
      assert.ok(headings.every(el=>el.parentElement.querySelector('svg > *')),app.slug);
      assert.deepEqual(app.en.highlights.map(h=>h.icon),app.zh.highlights.map(h=>h.icon));
      const schema=JSON.parse(page.querySelector('script[type="application/ld+json"]').textContent);
      const software = schema['@graph'].find(o=>o['@type']==='SoftwareApplication');
      assert.deepEqual(software.installUrl,stores.map(store=>app.platforms[store].url));
      assert.equal(software.description,copy.description);
      assert.notEqual(software.applicationCategory, 'ProductivityApplication');
      const play = app.platforms.googlePlay;
      if (play?.usPrice !== undefined) {
        assert.ok(play.priceCheckedAt && play.usPrice>=0);
        assert.deepEqual(software.offers, {'@type':'Offer', price:play.usPrice,
          priceCurrency:'USD', eligibleRegion:'US', url:play.url});
        const label = page.querySelector('#download a[href*="play.google.com"]').textContent;
        assert.match(label, /US|美区/);
        assert.ok(label.includes(play.usPrice ? '$'+play.usPrice.toFixed(2) : prefix==='/'?'Free download':'免费下载'));
      } else assert.equal(software.offers,undefined);
      const crumbs=schema['@graph'].find(o=>o['@type']==='BreadcrumbList').itemListElement;
      const category=prefix+'category/'+app.category+'/';
      assert.equal(crumbs[1].item,base+category);
      assert.ok(page.querySelector('article nav a[href="'+category+'"]'));
      const gallery=app.screenshots[prefix==='/'?'en':'zh'];
      assert.deepEqual(software.screenshot, gallery.map(shot=>base+shot.src));
      const shots = page.querySelectorAll('#gallery img');
      assert.equal(shots.length, gallery.length, app.slug);
      assert.equal(new Set(gallery.map(s=>s.alt)).size,shots.length,app.slug);
      for (const [index,shot] of [...shots].entries()) {
        assert.equal(shot.src, gallery[index].src);
        assert.equal(shot.alt,copy.name+' · '+gallery[index].alt);
        assert.doesNotMatch(shot.alt,/(Screenshot|界面截图) [0-9]+$/);
        assert.equal(shot.closest('button').getAttribute('aria-label'),shot.alt);
      }
      assert.equal(page.querySelectorAll('#gallery a').length, 0, app.slug);
      for (const shot of shots) {
        assert.ok(shot.closest('button[aria-controls="viewer"][aria-haspopup="dialog"]'), app.slug);
      }
      assert.ok(page.querySelector('dialog#viewer img#slide'), app.slug);
    }
  }
});

test('Both static homepages and ItemList show every visible product once, in the same order', () => {
  const lookup = new Map(products.map(p=>[p.slug,p]));
  let first;
  for (const prefix of ['/','/zh-cn/']) {
    const page=doc(prefix);
    const urls=[...page.querySelectorAll('#apps a')].map(a=>a.href);
    const ids=urls.map(url=>url.split('/').at(-2));
    assert.equal(ids.length, products.length);
    assert.deepEqual(new Set(ids),new Set(lookup.keys()));
    if(first) assert.deepEqual(first,ids);
    first=ids;
    const structured=JSON.parse(page.querySelector('script[type="application/ld+json"]').textContent);
    assert.deepEqual(structured['@graph'].find(o=>o['@type']==='ItemList').itemListElement.map(i=>i.url),urls.map(u=>base+u));
    for (let i=1;i<ids.length;i++) {
      const prev=lookup.get(ids[i-1]), next=lookup.get(ids[i]);
      if(next.featured) assert.ok(prev.featured && prev.order<=next.order);
      else if (!prev.featured) {
        assert.ok((prev.publishedAt||'') >= (next.publishedAt||''));
        if (!prev.publishedAt && !next.publishedAt) {
          assert.ok((prev.platforms.harmonyOS?.versionReleasedAt||'') >= (next.platforms.harmonyOS?.versionReleasedAt||''));
        }
      }
    }
  }
});

test('Sitemap, canonical, reciprocal language links, metadata and local assets', () => {
  assert.ok(read('dist/robots.txt').includes('Sitemap: '+base+'/sitemap-index.xml'));
  assert.ok(read('dist/sitemap-index.xml').includes('<loc>'+base+'/sitemap-0.xml</loc>'));
  const sitemap=read('dist/sitemap-0.xml');
  assert.deepEqual(new Set([...sitemap.matchAll(/<loc>([^<]+)<\/loc>/g)].map(m=>m[1])),new Set(pages.map(p=>base+p)));
  const titles = new Set(), descriptions = new Set();
  for(const path of pages) {
    const page=doc(path);
    // The previous property also has a stream for the same domain.
    const measurementId = page.documentElement.dataset.ga4Id;
    if (measurementId !== undefined) assert.equal(measurementId, 'G-XDS9F8VCDW', path);
    const en=path.replace(/^\/zh-cn\//,'/');
    for (const image of page.querySelectorAll('main img')) {
      assert.equal(image.getAttribute('draggable'), 'false', path);
      assert.ok(!image.closest('a[href^="/images/"]'), path);
    }
    assert.equal(page.documentElement.lang,path===en?'en':'zh-CN');
    assert.equal(page.querySelectorAll('h1').length,1);
    assert.equal(page.querySelector('[rel=canonical]').href,base+path);
    for(const [lang,target] of Object.entries({en,'zh-CN':'/zh-cn'+en,'x-default':en})) {
      assert.equal(page.querySelector('[hreflang="'+lang+'"]').href,base+target);
    }
    assert.equal(page.querySelector('meta[property="og:url"]').content,base+path);
    assert.ok(existsSync('dist'+new URL(page.querySelector('meta[property="og:image"]').content).pathname));
    assert.ok(page.title && !titles.has(page.title),path);
    titles.add(page.title);
    const description=page.querySelector('meta[name=description]').content;
    assert.ok(description && !descriptions.has(description),path);
    descriptions.add(description);
    assert.doesNotMatch(page.documentElement.outerHTML,/litecraft|example\.com|#\/apps\/|localhost|127\.0\.0\.1/i);
    const graph = JSON.parse(page.querySelector('script[type="application/ld+json"]').textContent)['@graph'];
    assert.doesNotMatch(JSON.stringify(graph), /utm_|referrer=|store-click\.txt/);
    const company = graph.find(node=>node['@type']==='Organization');
    assert.equal(graph.find(node=>node['@type']==='WebSite').publisher['@id'],company['@id']);
    assert.ok(page.querySelector('footer p').textContent.includes(company.legalName));
    if (path.includes('/apps/')) assert.equal(graph.find(node=>node['@type']==='SoftwareApplication').author['@id'],company['@id']);
    for(const el of page.querySelectorAll('[src], [href]')) {
      const link=el.getAttribute('src')||el.getAttribute('href');
      if (!el.closest('#download, #sticky')) {
        assert.doesNotMatch(link,/utm_|referrer=|store-click\.txt/);
        assert.ok(!el.hasAttribute('data-store'));
      }
      const url=new URL(link,base+path);
      if(url.origin===base) assert.ok(existsSync('dist'+url.pathname+(url.pathname.endsWith('/')?'index.html':'')),path+' → '+link);
    }
  }
});

test('Feature badges and app-specific FAQs match the catalog and FAQPage markup', () => {
  for (const [lang, prefix] of [['en', '/'], ['zh', '/zh-cn/']]) {
    const home = doc(prefix);
    const questions = new Set(), answers = new Set();
    for (const app of products) {
      const path = prefix + 'apps/' + app.slug + '/';
      const page = doc(path);
      const copy = app[lang];
      const tags = [...page.querySelectorAll('[data-feature-badges] span')].map(el => el.textContent.trim());
      assert.deepEqual(tags, copy.badges, path);
      assert.equal(new Set(tags).size, 3, path);
      for (const tag of tags) assert.doesNotMatch(tag, /^(Android|HarmonyOS|Google Play|AppGallery)$/i, path);
      assert.ok(home.querySelector('#apps a[href="' + path + '"]').textContent.includes(tags[0]), path);
      const items = [...page.querySelectorAll('article details')].map(el => ({
        q: el.querySelector('summary').textContent.trim(),
        a: el.querySelector('p').textContent.trim()
      }));
      assert.deepEqual(items, copy.faqs, path);
      assert.ok(items.length >= 2, path);
      for (const {q, a} of items) {
        for (const [seen, value] of [[questions, q], [answers, a]]) {
          const key = value.replaceAll(copy.name, '').replace(/\s+/g, '').toLowerCase();
          assert.ok(!seen.has(key), path + ' repeats ' + value);
          seen.add(key);
        }
      }
      const schema = JSON.parse(page.querySelector('script[type="application/ld+json"]').textContent);
      assert.deepEqual(schema['@graph'].find(o => o['@type'] === 'FAQPage').mainEntity,
        items.map(({q, a}) => ({'@type':'Question', name:q, acceptedAnswer:{'@type':'Answer', text:a}})), path);
    }
  }
});

test('Linked category archives contain just the selected apps in catalog order', () => {
  for (const prefix of ['/','/zh-cn/']) {
    const home = doc(prefix);
    const links = [...home.querySelectorAll('a[data-filter]')].map(a=>a.href);
    assert.deepEqual(new Set(links),new Set([prefix,...categories.map(id=>prefix+'category/'+id+'/')]));
    for (const id of categories) {
      const path = prefix+'category/'+id+'/';
      const page = doc(path);
      assert.equal(page.querySelector('a[data-filter][aria-current=page]').href,path);
      const expected = [...home.querySelectorAll('#apps a[data-category="'+id+'"]')].map(a=>a.href);
      assert.ok(expected.length);
      assert.deepEqual([...page.querySelectorAll('#apps a')].map(a=>a.href),expected);
      const schema = JSON.parse(page.querySelector('script[type="application/ld+json"]').textContent);
      const list = schema['@graph'].find(o=>o['@type']==='ItemList');
      assert.equal(list.numberOfItems,expected.length);
      assert.deepEqual(list.itemListElement.map(item=>item.url),expected.map(path=>base+path));
    }
  }
});

test('Search covers actual features, both languages and store aliases without button text', () => {
  for (const prefix of ['/','/zh-cn/']) {
    const page = doc(prefix);
    const index = [...page.querySelectorAll('#apps a')].map(el=>({
      slug:el.href.split('/').at(-2), text:el.dataset.search.toLowerCase()
    }));
    const match = term => new Set(index.filter(a=>a.text.includes(term.toLowerCase())).map(a=>a.slug));
    for (const [term,key] of [['Android','googlePlay'],['华为','harmonyOS'],['AppGallery','harmonyOS']]) {
      assert.deepEqual(match(term),new Set(products.filter(p=>p.platforms[key]).map(p=>p.slug)));
    }
    for (const [term,slug] of [['网格线','pose-camera'],['自动下潜','deep-sea-simulator'],['海报','deep-sea-simulator']]) {
      assert.ok(match(term).has(slug),term);
    }
    for (const label of ['查看','View']) assert.ok(match(label).size < products.length);
  }
});
