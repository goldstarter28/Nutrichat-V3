'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

function harness() {
  const file = path.resolve(__dirname, '../api/coach-chat.js');
  const calls = [];
  const ctx = {
    console,
    module: {exports: {}},
    require: require('node:module').createRequire(file),
    process: {env: {
      VERCEL_ENV: 'preview',
      GROQ_API_KEY: 'mock',
      ZAI_API_KEY: 'mock',
      COACH_FREE_ACCOUNTS_CONFIRMED: 'true'
    }},
    URL, AbortController, setTimeout, clearTimeout,
    fetch: async (url, opts) => {
      calls.push({url, body: JSON.parse(opts.body)});
      return {
        ok: true, status: 200,
        headers: {get: () => null},
        json: async () => ({
          choices: [{
            message: {content: 'Risposta di prova'},
            finish_reason: 'stop'
          }],
          usage: {prompt_tokens: 10, completion_tokens: 5}
        })
      };
    }
  };

  vm.createContext(ctx);
  vm.runInContext(fs.readFileSync(file, 'utf8'), ctx);

  return {
    calls,
    async call(body) {
      let status, payload;
      await ctx.module.exports({
        method: 'POST',
        headers: {
          origin: 'https://test.example',
          host: 'test.example'
        },
        body
      }, {
        setHeader() {},
        status(v) {status = v; return this;},
        json(v) {payload = v;}
      });
      return {status, payload};
    }
  };
}

for (const collaborativeV8 of [false, true]) {
  for (const aiConsent of [undefined, false, 'true', 1]) {
    test(`V911 blocks invalid consent: ${collaborativeV8}/${aiConsent}`, async () => {
      const h = harness();
      const r = await h.call({
        question: 'Spiegami le proteine',
        collaborativeV8,
        aiConsent,
        externalV8: true
      });
      assert.equal(r.status, 403);
      assert.equal(h.calls.length, 0);
    });
  }
}

test('V911 private scopes never route to Z.ai', async () => {
  const h = harness();
  const r = await h.call({
    question: 'Spiegami la differenza tra amido e zuccheri',
    aiConsent: true,
    collaborativeV8: true,
    externalV8: true,
    genericV871: true,
    smartVersion: 736,
    scopes: {nutrition: true},
    history: [],
    context: {}
  });
  assert.equal(r.status, 200);
  assert.ok(h.calls.length > 0);
  assert.ok(h.calls.every(x => x.url.includes('groq.com')));
});

test('V911 isolated generic request retains external routing', async () => {
  const h = harness();
  const r = await h.call({
    question: 'Spiegami la differenza tra amido e zuccheri',
    aiConsent: true,
    collaborativeV8: true,
    externalV8: true,
    genericV871: true,
    smartVersion: 736,
    scopes: {},
    history: [],
    context: {}
  });
  assert.equal(r.status, 200);
  assert.match(h.calls[0].url, /z\.ai/);
});

test('V911 non-generic request cannot use external fallback', async () => {
  const h = harness();
  const r = await h.call({
    question: 'Spiegami il ruolo delle fibre',
    aiConsent: true,
    collaborativeV8: true,
    externalV8: true,
    genericV871: false,
    smartVersion: 736,
    scopes: {},
    history: [],
    context: {}
  });
  assert.equal(r.status, 200);
  assert.ok(h.calls.length > 0);
  assert.ok(h.calls.every(x => x.url.includes('groq.com')));
});
