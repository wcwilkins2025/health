/* Steadfast Bring!: send a shopping list to the person's own Bring! list.
   Bring! has no public API for this; these are the endpoints its own apps use (the same ones the open-source
   bring-api package uses). Each person connects their own Bring! account: their email and password are kept in
   user_bring, which no browser can read; only the bring function (index.ts) reads it, for that person alone.
   Plain JavaScript with no Deno or Node APIs: index.ts runs it and the node tests load it with a fake fetch. */

export const BASE = 'https://api.getbring.com/rest/';
const LOCALES = 'https://web.getbring.com/locale/';
// the public client key that ships in Bring!'s own apps (not a secret, not ours)
const HEADERS = { 'X-BRING-API-KEY': 'cof4Nc6D8saplXjE3h3HXqHH8m7VU2i1Gs0g85Sp', 'X-BRING-CLIENT': 'android', 'X-BRING-APPLICATION': 'bring', 'X-BRING-COUNTRY': 'US' };
const SUPPORTED = ['de-AT', 'de-CH', 'de-DE', 'en-AU', 'en-CA', 'en-GB', 'en-US', 'es-ES', 'fr-CH', 'fr-FR', 'hu-HU', 'it-CH', 'it-IT', 'nb-NO', 'nl-NL', 'pl-PL', 'pt-BR', 'ru-RU', 'sv-SE', 'tr-TR'];

export class BringError extends Error { constructor(msg, status = 502) { super(msg); this.status = status; } }

/** Sign in to Bring!. deps.fetch is the platform fetch (or a fake in tests). */
export async function login(email, password, deps) {
  email = String(email || '').trim();
  if (!email || !password) throw new BringError('Type your Bring! email and password.', 422);
  let r;
  try {
    r = await deps.fetch(BASE + 'v2/bringauth', { method: 'POST', headers: { ...HEADERS, 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({ email, password }).toString() });
  } catch (e) { throw new BringError('Could not reach Bring!. Try again in a minute.'); }
  if (r.status === 401 || r.status === 400 || r.status === 404) throw new BringError('Bring! did not accept that email and password. Check them in the Bring! app (Profile), then try again.', 422);
  if (!r.ok) throw new BringError(`Bring! had an error (${r.status}). Try again shortly.`);
  const d = await r.json();
  return { uuid: d.uuid, publicUuid: d.publicUuid, auth: `${d.token_type || 'Bearer'} ${d.access_token}`, defaultList: d.bringListUUID || '' };
}

async function call(s, method, path, deps, body) {
  let r;
  const headers = { ...HEADERS, Authorization: s.auth, 'X-BRING-USER-UUID': s.uuid, 'X-BRING-PUBLIC-USER-UUID': s.publicUuid || '' };
  if (body) headers['Content-Type'] = 'application/json';
  try { r = await deps.fetch(BASE + path, { method, headers, body: body ? JSON.stringify(body) : undefined }); }
  catch (e) { throw new BringError('Could not reach Bring!. Try again in a minute.'); }
  if (r.status === 401) throw new BringError('Bring! signed us out. Connect Bring! again.', 422);
  if (r.status === 404) throw new BringError('Bring! does not know that list any more. Pick a list again.', 422);
  if (!r.ok) throw new BringError(`Bring! had an error (${r.status}). Try again shortly.`);
  const t = await r.text();
  return t ? JSON.parse(t) : {};
}

/** The person's lists, as [{uuid, name}], with their default list first. */
export async function lists(s, deps) {
  const d = await call(s, 'GET', `bringusers/${s.uuid}/lists`, deps);
  const out = (d.lists || []).map(l => ({ uuid: l.listUuid, name: l.name }));
  out.sort((a, b) => (b.uuid === s.defaultList) - (a.uuid === s.defaultList));
  return out;
}

/* Bring! keeps its catalog under German names and shows them in the list's language. An item sent under its
   catalog name gets Bring!'s picture and aisle; anything else is added as typed. Best effort: if the language
   files cannot be read, items go in as typed. */
async function catalog(s, listUuid, deps) {
  try {
    const set = await call(s, 'GET', `bringusersettings/${s.uuid}`, deps);
    const ls = (set.userlistsettings || []).find(x => x.listUuid === listUuid);
    const lang = ls && (ls.usersettings || []).find(x => x.key === 'listArticleLanguage');
    const locale = (lang && lang.value) || 'en-US';
    if (!SUPPORTED.includes(locale) || locale.startsWith('de-')) return {};
    const r = await deps.fetch(LOCALES + `articles.${locale}.json`, { method: 'GET' });
    if (!r.ok) return {};
    const words = await r.json(), back = {};
    for (const [key, shown] of Object.entries(words)) if (typeof shown === 'string') back[shown.toLowerCase()] = key;
    return back;
  } catch (e) { return {}; }
}

/** Items [{name, spec}] onto the list's to-buy section. Returns how many were sent. */
export async function send(s, listUuid, items, deps) {
  items = (items || []).map(x => ({ name: String(x.name || '').trim().slice(0, 80), spec: String(x.spec || '').trim().slice(0, 80) })).filter(x => x.name);
  if (!items.length) throw new BringError('Nothing on the list to send.', 422);
  if (items.length > 300) throw new BringError('That is more than 300 items; send fewer at a time.', 422);
  const words = await catalog(s, listUuid, deps);
  const changes = items.map(x => ({ itemId: words[x.name.toLowerCase()] || x.name, spec: x.spec, uuid: null, operation: 'TO_PURCHASE',
    accuracy: '0.0', altitude: '0.0', latitude: '0.0', longitude: '0.0' }));
  await call(s, 'PUT', `v2/bringlists/${listUuid}/items`, deps, { changes, sender: '' });
  return items.length;
}

/** One request from the page. `saved` is the person's row ({email, password, list_uuid, list_name}) or null.
    Returns { reply, save } where save is the new row, null to delete it, or undefined to leave it. */
export async function handle(action, body, saved, deps) {
  const status = row => ({ connected: !!(row && row.email && row.password), email: row ? row.email : '', list_uuid: row ? row.list_uuid || '' : '', list_name: row ? row.list_name || '' : '' });
  if (action === 'status') return { reply: status(saved) };
  if (action === 'disconnect') return { reply: status(null), save: null };
  if (action === 'connect') {
    const s = await login(body.email, body.password, deps), ls = await lists(s, deps);
    const first = ls[0] || { uuid: s.defaultList, name: 'My list' };
    const row = { email: String(body.email).trim(), password: String(body.password), list_uuid: first.uuid, list_name: first.name };
    return { reply: { ...status(row), lists: ls }, save: row };
  }
  if (!status(saved).connected) throw new BringError('Connect Bring! first.', 422);
  const s = await login(saved.email, saved.password, deps);
  if (action === 'lists') return { reply: { ...status(saved), lists: await lists(s, deps) } };
  if (action === 'pick') {
    const ls = await lists(s, deps), hit = ls.find(l => l.uuid === body.list_uuid);
    if (!hit) throw new BringError('That list is not in your Bring! account.', 422);
    const row = { ...saved, list_uuid: hit.uuid, list_name: hit.name };
    return { reply: status(row), save: row };
  }
  if (action === 'send') {
    if (!saved.list_uuid) throw new BringError('Pick a Bring! list first.', 422);
    const sent = await send(s, saved.list_uuid, body.items, deps);
    return { reply: { sent, list_name: saved.list_name } };
  }
  throw new BringError('Unknown request.', 400);
}

/* ---------- the sign-in is stored sealed ----------
   AES-256-GCM, the cipher NIST and the NSA's quantum-safe suite (CNSA 2.0) name for data at rest: a quantum
   computer halves a symmetric key's strength at best, so a 256-bit key stays out of reach. A fresh random 96-bit
   nonce per seal; the person's user id is bound in as associated data, so a sealed row copied onto another account
   does not open. The 32-byte key lives only in the function's secrets (BRING_SEAL_KEY, base64), never in the
   database or this repo. Web Crypto only: the same code runs in Deno and in node. */
const b64 = u8 => btoa(String.fromCharCode(...u8));
const unb64 = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));
async function sealKey(keyB64) {
  let raw;
  try { raw = unb64(String(keyB64 || '')); } catch (e) { raw = new Uint8Array(0); }
  if (raw.length !== 32) throw new BringError('Bring! is not set up on this site yet (the sealing key is missing).', 500);
  return crypto.subtle.importKey('raw', raw, { name: 'AES-GCM' }, false, ['encrypt', 'decrypt']);
}
export async function seal(obj, keyB64, userId) {
  const key = await sealKey(keyB64), iv = crypto.getRandomValues(new Uint8Array(12));
  const ct = await crypto.subtle.encrypt({ name: 'AES-GCM', iv, additionalData: new TextEncoder().encode(String(userId)), tagLength: 128 }, key, new TextEncoder().encode(JSON.stringify(obj)));
  return 'v1.' + b64(iv) + '.' + b64(new Uint8Array(ct));
}
export async function unseal(str, keyB64, userId) {
  const key = await sealKey(keyB64), [v, iv, ct] = String(str || '').split('.');
  if (v !== 'v1' || !iv || !ct) throw new BringError('The saved Bring! sign-in could not be read. Connect Bring! again.', 422);
  try {
    const pt = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: unb64(iv), additionalData: new TextEncoder().encode(String(userId)), tagLength: 128 }, key, unb64(ct));
    return JSON.parse(new TextDecoder().decode(pt));
  } catch (e) { throw new BringError('The saved Bring! sign-in could not be read. Connect Bring! again.', 422); }
}
/** The stored row ({sealed, list_uuid, list_name}) to what handle() works with, and back. */
export async function openRow(row, keyB64, userId) {
  if (!row || !row.sealed) return null;
  const who = await unseal(row.sealed, keyB64, userId);
  return { email: who.email, password: who.password, list_uuid: row.list_uuid || '', list_name: row.list_name || '' };
}
export async function closeRow(row, keyB64, userId) {
  return { sealed: await seal({ email: row.email, password: row.password }, keyB64, userId), list_uuid: row.list_uuid || '', list_name: row.list_name || '' };
}
