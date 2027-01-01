// Saves the site's content to GitHub, only for a passkey listed in PASSKEYS.
// Cloudflare variables: PASSKEYS = [ {..}, {..} ]   GITHUB_TOKEN (secret)
const FILE = 'https://api.github.com/repos/gturboz/megcreations/contents/data/listings.json';
const MAX_BYTES = 20 * 1024 * 1024;
const enc = new TextEncoder();

const reply = (status, error) => new Response(JSON.stringify(error ? {error} : {ok: true}), {status, headers: {'content-type': 'application/json', 'cache-control': 'no-store'}});
const fromB64 = s => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0));
const b64url = b => btoa(String.fromCharCode(...new Uint8Array(b))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const sha256 = async d => new Uint8Array(await crypto.subtle.digest('SHA-256', d));
function toBase64(str) {
  const bytes = enc.encode(str); let bin = '';
  for (let i = 0; i < bytes.length; i += 32768) bin += String.fromCharCode(...bytes.subarray(i, i + 32768));
  return btoa(bin);
}
// passkey signatures arrive DER encoded; Web Crypto wants the two numbers side by side
function derToRaw(der) {
  const out = new Uint8Array(64); let i = 2;
  for (const offset of [0, 32]) {
    const len = der[i + 1]; let n = der.subarray(i + 2, i + 2 + len); i += 2 + len;
    while (n.length > 32) n = n.subarray(1);
    out.set(n, offset + 32 - n.length);
  }
  return out;
}

async function verify(a, body, ts, request, env) {
  const passkey = JSON.parse(env.PASSKEYS || '[]').find(k => k.id === a.id);
  if (!passkey) return false;
  const url = new URL(request.url);
  const clientBytes = fromB64(a.clientDataJSON);
  const client = JSON.parse(new TextDecoder().decode(clientBytes));
  const expected = b64url(await sha256(enc.encode(ts + '.' + body)));
  if (client.type !== 'webauthn.get' || client.origin !== url.origin || client.challenge !== expected) return false;
  const auth = fromB64(a.authenticatorData);
  const rp = await sha256(enc.encode(url.hostname));
  if (auth.length < 37 || rp.some((v, i) => auth[i] !== v)) return false;
  if ((auth[32] & 0x05) !== 0x05) return false; // present AND verified (Touch ID / Face ID / device lock)
  const key = await crypto.subtle.importKey('spki', fromB64(passkey.key), {name: 'ECDSA', namedCurve: 'P-256'}, false, ['verify']);
  const signed = new Uint8Array([...auth, ...await sha256(clientBytes)]);
  return crypto.subtle.verify({name: 'ECDSA', hash: 'SHA-256'}, key, derToRaw(fromB64(a.signature)), signed);
}

export async function onRequestPost({request, env}) {
  let body, ts, ok, content;
  try {
    const raw = await request.text();
    if (raw.length > MAX_BYTES) return reply(413, 'too_large');
    const req = JSON.parse(raw);
    body = req.body; ts = req.ts;
    ok = Math.abs(Date.now() - ts) < 5 * 60 * 1000 && await verify(req.assertion, body, ts, request, env);
    if (ok) content = JSON.parse(body);
  } catch (e) { return reply(400, 'bad_request'); }
  if (!ok) return reply(401, 'not_allowed');
  if (!content || !Array.isArray(content.listings) || content.savedAt !== ts) return reply(400, 'bad_request');

  const headers = {authorization: 'Bearer ' + env.GITHUB_TOKEN, accept: 'application/vnd.github+json', 'user-agent': 'megs-studio'};
  const current = await fetch(FILE, {headers});
  if (!current.ok) return reply(502, 'upstream_error');
  const file = await current.json();
  // refuse a replayed or out-of-date save. Read the raw file: the JSON reply omits content over 1 MB.
  const rawOld = await fetch(FILE, {headers: {...headers, accept: 'application/vnd.github.raw+json'}});
  if (!rawOld.ok) return reply(502, 'upstream_error');
  let old = {};
  try { old = JSON.parse(await rawOld.text()); } catch (e) { /* unreadable file: allow it to be repaired */ }
  if (old.savedAt && old.savedAt >= ts) return reply(409, 'conflict');
  const put = await fetch(FILE, {method: 'PUT', headers, body: JSON.stringify({message: "Update from Meg's studio", content: toBase64(body), sha: file.sha})});
  if (put.status === 409) return reply(409, 'conflict');
  return put.ok ? reply(200) : reply(502, 'upstream_error');
}
