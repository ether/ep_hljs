'use strict';

const assert = require('assert').strict;
const {JSDOM} = require('jsdom');
const common = require('ep_etherpad-lite/tests/backend/common');
const padManager = require('ep_etherpad-lite/node/db/PadManager');
const store = require('../../../../lib/padLanguageStore');
const renderer = require('../../../../lib/exportRenderer');

describe(__filename, function () {
  before(async function () { await common.init(); });

  it('wraps tokens in hljs spans for an explicit language', async function () {
    const padId = `export-explicit-${common.randomString()}`;
    await padManager.getPad(padId, '\n');
    await store.set(padId, {language: 'python', autoDetect: false});
    const html = await renderer.renderLine(padId, 'def add(a, b): return a + b');
    assert.match(html, /<span class="hljs-keyword">def<\/span>/);
  });

  it('uses auto-detect when autoDetect=true', async function () {
    const padId = `export-auto-${common.randomString()}`;
    await padManager.getPad(padId, '\n');
    const html = await renderer.renderLine(padId, 'function f() { return 1; }');
    // hljs wraps function in hljs-function or hljs-keyword depending on the
    // detected language; just assert that some highlighting span was emitted.
    assert.match(html, /<span class="hljs-/);
  });

  it('returns plain escaped text for plaintext or auto with no signal', async function () {
    const padId = `export-plain-${common.randomString()}`;
    await padManager.getPad(padId, '\n');
    const html = await renderer.renderLine(padId, '');
    assert.equal(html, '');
  });

  it('preserves escaped source text and indentation in highlighted HTML', async function () {
    const padId = `export-entities-${common.randomString()}`;
    await padManager.getPad(padId, '\n');
    await store.set(padId, {language: 'javascript', autoDetect: false});
    const html = await renderer.renderLine(padId,
        '&nbsp; const x = <strong>&quot;&lt;tag&gt; &amp; &#128512; &amp;lt;&quot;</strong>;' +
        ' if (a &lt; b &amp;&amp; c &gt; d) &#x2F;&#x2F; &#x27;comment&#x27;');
    const document = new JSDOM(html).window.document;
    assert.equal(document.body.textContent,
        '\u00a0 const x = "<tag> & 😀 &lt;"; if (a < b && c > d) // \'comment\'');
    assert.equal(document.querySelector('tag'), null);
    assert.equal(document.querySelector('.hljs-string').textContent, '"<tag> & 😀 &lt;"');
    assert.equal(document.querySelector('.hljs-comment').textContent, "// 'comment'");
  });

  it('preserves escaped source in the failsoft plain-text export', async function () {
    const padId = `export-entities-off-${common.randomString()}`;
    await padManager.getPad(padId, '\n');
    await store.set(padId, {language: 'off', autoDetect: false});
    const html = await renderer.renderLine(padId, '&lt;tag&gt; &amp;lt; &amp; &#233;');
    const document = new JSDOM(html).window.document;
    assert.equal(document.body.textContent, '<tag> &lt; & é');
    assert.equal(document.querySelector('tag'), null);
  });

  it('preserves code text when exporting an actual pad via HTTP', async function () {
    const padId = `export-http-entities-${common.randomString()}`;
    const text = '  const x = "<tag> & 😀 &lt;"; if (a < b && c > d) // comment';
    const pad = await padManager.getPad(padId, '\n');
    await pad.setText(`${text}\n`);
    await store.set(padId, {language: 'javascript', autoDetect: false});
    const res = await common.agent.get(`/p/${padId}/export/html`).expect(200);
    const document = new JSDOM(res.text).window.document;
    assert.equal(document.body.textContent.replace(/\u00a0/g, ' ').replace(/^\n+|\n+$/g, ''), text);
    assert.equal(document.querySelector('tag'), null);
    assert.equal(document.querySelector('.hljs-string').textContent, '"<tag> & 😀 &lt;"');
    assert.equal(document.querySelector('.hljs-comment').textContent, '// comment');
  });

  it('emits theme css through stylesForExport hook', async function () {
    const css = await renderer.stylesForExport();
    assert.match(css, /\.hljs-keyword/);
  });

  it('does not throw on a malformed line (failsoft)', async function () {
    const padId = `export-soft-${common.randomString()}`;
    await padManager.getPad(padId, '\n');
    const html = await renderer.renderLine(padId, ' weird�');
    assert.match(html, /weird/);
  });
});
