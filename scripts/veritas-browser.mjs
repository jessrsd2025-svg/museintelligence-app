// Requires playwright-core and Chromium on the test host. All HTTP requests are intercepted.
import { chromium } from 'playwright-core';
import { build } from 'esbuild';
import assert from 'node:assert/strict';

const { outputFiles } = await build({
  stdin: { contents: "import {createRoot} from 'react-dom/client'; import App from './src/App'; createRoot(document.getElementById('app')).render(<App/>);", loader:'tsx', resolveDir:process.cwd() },
  jsx:'automatic', minify:true, bundle:true, write:false, outfile:'demo.js'
});
const browser = await chromium.launch({executablePath:process.env.CHROMIUM_PATH || '/usr/bin/chromium'});
try {
  const page = await browser.newPage({serviceWorkers:'block',viewport:{width:360,height:780}});
  page.setDefaultTimeout(15000);
  let sessionFixture = false;
  const sent = [], errors = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.route('**/*', async route => {
    const req = route.request(), path = new URL(req.url()).pathname;
    if (req.resourceType() === 'document') return route.fulfill({contentType:'text/html',
      body:'<!doctype html>' + (sessionFixture ? '<meta name="muse-prompt-session" content="offline-test-only">' : '') + '<link rel="stylesheet" href="/demo.css"><div id="app"></div><script src="/demo.js"></script>'});
    if (path === '/api/prompt-dispatch') {
      sent.push(req.postData());
      return route.fulfill({status:503,json:{error:'offline test'}});
    }
    const asset = outputFiles.find(f=>f.path.endsWith(path));
    if(asset) return route.fulfill({body:Buffer.from(asset.contents),contentType:path.endsWith('.css')?'text/css':'text/javascript'});
    return route.fulfill({json:[]});
  });
  const input = page.locator('#prompt-input');
  const panel = page.locator('.veritas-stars');
  for(const [path, title] of Object.entries({'':'Start here',prompt:'Start here',documents:'Documents',gates:'Gates',market:'Market',github:'GitHub',library:'Venus',renderings:'Moon',provenance:'Mars',quarantine:'Red Hollow'})) {
    console.log('Testing', path); await page.goto('http://localhost/'+path);
    await input.waitFor();
    assert.equal(await input.count(),1);
    assert.ok((await panel.locator('div[aria-live] strong').innerText()).startsWith(title),path);
    assert.equal(await panel.locator('.vs-map button').count(),9);
    assert.ok(await panel.evaluate(el=>el.scrollWidth<=el.clientWidth));
    for(const lang of ['en','hi']) {
      const copy = await panel.locator('div[aria-live]').locator(lang==='hi'?'p[lang=hi]':'p:first-of-type').innerText();
      await panel.locator(':scope > button[lang='+lang+']').click();
      assert.equal(await input.inputValue(),copy);
      assert.ok(await input.evaluate(el=>el===document.activeElement));
      await input.fill('');
    }
  }
  await page.goto('http://localhost/library');
  const source = panel.locator('.vs-source');
  for (const lang of ['en','hi']) {
    await source.getByRole('button',{name:/Read source/}).click();
    await source.getByRole('status').waitFor();
    const quote = await source.locator('blockquote').textContent();
    const link = await source.locator('a').getAttribute('href');
    assert.match(link, /AGENTS.md#L383-L394$/);
    assert.match(quote, /SOURCE_REPORTED/);
    assert.equal(await input.inputValue(),'');
    await source.getByRole('button',{name:lang==='en'?'Ask with source':'स्रोत के साथ पूछें'}).click();
    const draft = await input.inputValue();
    assert.ok(draft.includes(quote) && draft.includes(link));
    assert.ok(draft.startsWith(lang==='en'?'How can I':'मैं मूल'));
    assert.ok(await input.evaluate(el=>el===document.activeElement));
    await input.fill('');
  }
  await page.goto('http://localhost/');
  for(const id of ['I','II','III','IV','V','VI','VII','VIII','IX']) {
    for(const lang of ['en','hi']) {
      await page.locator('#veritas-'+id).press(lang==='hi'?'Space':'Enter');
      assert.equal(await page.locator('#veritas-'+id).getAttribute('aria-pressed'),'true');
      assert.equal(await input.inputValue(),'');
      await panel.locator(':scope > button[lang='+lang+']').click();
      assert.equal(/[\u0900-\u097F]/.test(await input.inputValue()) || lang==='en',true);
      await input.fill('');
    }
  }
  assert.equal(sent.length,0);
  await page.getByRole('button',{name:'Add Files',exact:true}).click();
  await page.locator('dialog input[type=file]').setInputFiles({name:'test-record.md',mimeType:'text/markdown',buffer:Buffer.from('A river reading at noon.')});
  await page.locator('dialog').getByText('test-record.md',{exact:true}).first().waitFor();
  await page.reload();
  await page.getByRole('button',{name:'Add Files',exact:true}).click();
  await page.locator('dialog').getByText('test-record.md',{exact:true}).first().waitFor();
  await page.getByText('Return to prompt',{exact:true}).click();
  await page.getByText('Reading IndexedDB staged files…').waitFor({state:'hidden'});
  await input.fill('What does this passage report?');
  await input.press('Shift+Enter');
  assert.equal(sent.length,0);
  await input.press('Enter');
  await page.getByText(/HOLD.*MISSING_SESSION_TOKEN/).first().waitFor();
  assert.equal(sent.length,0);
  sessionFixture = true;
  await page.reload();
  await input.waitFor();
  await page.getByText('Reading IndexedDB staged files…').waitFor({state:'hidden'});
  for (const [i, question] of ['What does this passage report?', 'What is the date of this record?'].entries()) {
    await input.fill(question);
    const response = page.waitForResponse(r => r.url().endsWith('/api/prompt-dispatch'));
    if (i === 0) await input.press('Enter');
    else await page.getByRole('button',{name:'Send',exact:true}).click();
    await response;
    await page.getByRole('button',{name:'Send',exact:true}).waitFor();
    assert.equal(sent.length, i+1);
    assert.equal(JSON.parse(sent[i]).prompt,question);
  }
  assert.deepEqual(errors,[]);
  console.log('10 surfaces, 18 node drafts, file reload, Enter and Send passed with intercepted requests.');
} finally { await browser.close(); }
