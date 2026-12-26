// Decides where a URL should open. Pure functions so they are easy to test.
const TK_HOME = 'https://tk.xyz/';
const TK_NEW_NOTE = 'https://tk.xyz/new';

// Providers that Medium's sign-in page may hand off to. Only allowed in-app
// while a login is in progress (see AUTH_WINDOW_MS).
const AUTH_PROVIDER_HOSTS = new Set([
  'accounts.google.com',
  'appleid.apple.com',
  'idmsa.apple.com',
  'www.facebook.com',
  'm.facebook.com',
  'x.com',
  'api.twitter.com',
]);
const AUTH_WINDOW_MS = 10 * 60 * 1000;

function parse(url) {
  try {
    return new URL(url);
  } catch {
    return null;
  }
}

function isTK(u) {
  return u.hostname === 'tk.xyz' || u.hostname.endsWith('.tk.xyz');
}

// Medium's internal auth endpoints: /m/signin, /m/global-identity, /m/callback/*
function isMediumAuth(u) {
  return (u.hostname === 'medium.com' || u.hostname === 'www.medium.com') && u.pathname.startsWith('/m/');
}

function isAuthProvider(u) {
  return AUTH_PROVIDER_HOSTS.has(u.hostname);
}

// Returns 'tk' | 'auth' | 'external' | 'ignore'
function classify(url, { authActive = false } = {}) {
  const u = parse(url);
  if (!u) return 'ignore';
  if (u.protocol === 'about:') return 'ignore';
  if (u.protocol !== 'https:' && u.protocol !== 'http:') return 'external';
  if (isTK(u)) return 'tk';
  if (isMediumAuth(u)) return 'auth';
  if (authActive && isAuthProvider(u)) return 'auth';
  return 'external';
}

// True when this URL is Medium's sign-in endpoint, i.e. a login is starting.
function startsAuth(url) {
  const u = parse(url);
  return !!u && isMediumAuth(u);
}

module.exports = { TK_HOME, TK_NEW_NOTE, AUTH_WINDOW_MS, classify, startsAuth };
