// Prepared integration. Not loaded by the production application until cutover.
// Portal tokens are sent only to Portal Auth and the configured Education gateway.
export function createPortalAuth(config, env = globalThis) {
  const issuer = 'https://yvrrfedbaugqfgrvnmar.supabase.co/auth/v1';
  const key = 'tcms.education.oauth.transaction.v1';
  let tokens = null, epoch = 0;
  const encode = bytes => env.btoa(String.fromCharCode(...bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  const random = () => encode(env.crypto.getRandomValues(new Uint8Array(32)));
  function ready() {
    if (config.enabled !== true || !config.clientId || !config.callback || !config.gateway) throw Error('Education integration is not activated.');
    for (const value of [config.callback, config.gateway]) {
      const url = new URL(value);
      if (url.protocol !== 'https:' || url.username || url.password || url.hash || url.search) throw Error('An exact HTTPS address is required.');
    }
    if (new URL(config.gateway).origin !== 'https://stzxapveaocuzbidpfng.supabase.co') throw Error('Unexpected Education gateway.');
  }
  async function begin() {
    ready();
    tokens = null; epoch++;
    const verifier = random(), state = random();
    const challenge = encode(new Uint8Array(await env.crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier))));
    env.sessionStorage.setItem(key, JSON.stringify({verifier, state, created: Date.now()}));
    const url = new URL(issuer + '/oauth/authorize');
    Object.entries({response_type:'code', client_id:config.clientId, redirect_uri:config.callback,
      scope:'openid profile email', state, code_challenge:challenge, code_challenge_method:'S256'}).forEach(([k,v]) => url.searchParams.set(k,v));
    return url.href;
  }
  async function complete(callbackUrl) {
    ready();
    tokens = null;
    const current = ++epoch;
    const url = new URL(callbackUrl), expected = new URL(config.callback);
    if (url.origin !== expected.origin || url.pathname !== expected.pathname || url.hash) throw Error('Unexpected callback.');
    // Consume before any network request; a code or transaction cannot be replayed.
    const raw = env.sessionStorage.getItem(key);
    env.sessionStorage.removeItem(key);
    env.history.replaceState(null, '', expected.pathname);
    let transaction;
    try { transaction = JSON.parse(raw); } catch { /* Reject below. */ }
    if (!transaction || !Number.isFinite(transaction.created) || Date.now() - transaction.created > 300000 ||
        transaction.created > Date.now() || url.searchParams.getAll('state').length !== 1 ||
        url.searchParams.get('state') !== transaction.state) throw Error('Login request expired or does not match this tab.');
    if (url.searchParams.has('error')) throw Error('Portal authorization was not granted.');
    if (url.searchParams.getAll('code').length !== 1 || !url.searchParams.get('code')) throw Error('Authorization code is missing.');
    const response = await env.fetch(issuer + '/oauth/token', {method:'POST', cache:'no-store',
      headers:{'Content-Type':'application/x-www-form-urlencoded'},
      body:new URLSearchParams({grant_type:'authorization_code', client_id:config.clientId,
        redirect_uri:config.callback, code:url.searchParams.get('code'), code_verifier:transaction.verifier}),
      signal:AbortSignal.timeout(20000)});
    if (!response.ok) throw Error('Portal could not complete the login.');
    const result = await response.json();
    if (epoch !== current) throw Error('The session changed.');
    if (typeof result.access_token !== 'string' || !result.access_token || !Number.isFinite(result.expires_in) || result.expires_in <= 0 || result.token_type?.toLowerCase() !== 'bearer') throw Error('Unexpected token response.');
    // Never trust decoded browser claims for identity or roles. The gateway verifies them.
    tokens = {access:result.access_token, expires:Date.now() + result.expires_in * 1000};
    try { return await request('education_get_access'); }
    catch (error) { if (epoch === current) tokens = null; throw error; }
  }
  async function request(name, args = {}) {
    ready();
    if (!tokens || tokens.expires <= Date.now()) { tokens = null; throw Error('Reopen Education through the Portal.'); }
    const current = epoch;
    if (!/^education_[a-z_]+$/.test(name) || !args || Array.isArray(args) || typeof args !== 'object') throw Error('Invalid Education request.');
    const response = await env.fetch(config.gateway, {method:'POST', cache:'no-store',
      headers:{'Content-Type':'application/json', Authorization:'Bearer ' + tokens.access},
      body:JSON.stringify({rpc:name,args}),signal:AbortSignal.timeout(20000)});
    if (!response.ok) {
      if (epoch === current && (response.status === 401 || response.status === 403)) tokens = null;
      const error = Error('Education refused this operation (' + response.status + ').');
      error.status = response.status;
      throw error;
    }
    const result = await response.json();
    if (epoch !== current) throw Error('The session changed.');
    return result.data;
  }
  function clear() { epoch++; tokens = null; env.sessionStorage.removeItem(key); }
  return Object.freeze({begin, complete, request, clear});
}
