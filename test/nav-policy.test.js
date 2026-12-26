const test = require('node:test');
const assert = require('node:assert');
const { classify, startsAuth } = require('../src/nav-policy');

test('tk.xyz and subdomains stay in app', () => {
  for (const u of ['https://tk.xyz/', 'https://tk.xyz/new', 'https://collab.tk.xyz/x', 'https://assets.tk.xyz/a.js']) {
    assert.equal(classify(u), 'tk', u);
  }
});

test('lookalike domains are external', () => {
  for (const u of ['https://eviltk.xyz/', 'https://tk.xyz.evil.com/', 'https://nottk.xyz']) {
    assert.equal(classify(u), 'external', u);
  }
});

test('only Medium auth endpoints are in-app', () => {
  assert.equal(classify('https://medium.com/m/signin'), 'auth');
  assert.equal(classify('https://medium.com/m/callback/google'), 'auth');
  assert.equal(classify('https://medium.com/@someone/a-post'), 'external');
  assert.equal(classify('https://medium.com/'), 'external');
});

test('OAuth providers are in-app only during a login', () => {
  const u = 'https://accounts.google.com/o/oauth2/v2/auth';
  assert.equal(classify(u), 'external');
  assert.equal(classify(u, { authActive: true }), 'auth');
});

test('non-http schemes and about:blank', () => {
  assert.equal(classify('mailto:a@b.c'), 'external');
  assert.equal(classify('about:blank'), 'ignore');
  assert.equal(classify('not a url'), 'ignore');
});

test('startsAuth only for Medium sign-in', () => {
  assert.ok(startsAuth('https://medium.com/m/signin'));
  assert.ok(!startsAuth('https://accounts.google.com/'));
});
