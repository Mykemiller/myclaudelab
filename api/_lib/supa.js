// Shared Supabase Auth helpers for the middleware and the API functions.
// Runs on Vercel's edge runtime: fetch and WebCrypto only, no SDK.
// Environment variables (set in Vercel, never in this public repo):
//   SUPABASE_URL                 https://<ref>.supabase.co
//   SUPABASE_ANON_KEY            the publishable (anon) key
//   SUPABASE_SERVICE_ROLE_KEY    the secret (service role) key, server only

export const AT = "cw_at"; // access token cookie (about an hour)
export const RT = "cw_rt"; // refresh token cookie (30 days)
const THIRTY_DAYS = 60 * 60 * 24 * 30;
const enc = new TextEncoder();

export function env() {
  return {
    url: (process.env.SUPABASE_URL || "").replace(/\/+$/, ""),
    anon: process.env.SUPABASE_ANON_KEY || "",
    secret: process.env.SUPABASE_SERVICE_ROLE_KEY || "",
  };
}
export const configured = () => { const e = env(); return !!(e.url && e.anon && e.secret); };

export function readCookie(req, name) {
  const part = (req.headers.get("cookie") || "").split(/;\s*/).find((p) => p.startsWith(name + "="));
  return part ? decodeURIComponent(part.slice(name.length + 1)) : "";
}
export function sessionCookies(s) {
  const at = Math.max(60, Math.min(Number(s.expires_in) || 3600, 86400));
  return [
    `${AT}=${encodeURIComponent(s.access_token)}; Path=/; Max-Age=${at}; HttpOnly; Secure; SameSite=Lax`,
    `${RT}=${encodeURIComponent(s.refresh_token)}; Path=/; Max-Age=${THIRTY_DAYS}; HttpOnly; Secure; SameSite=Lax`,
  ];
}
export const clearCookies = () => [AT, RT].map((n) => `${n}=; Path=/; Max-Age=0; HttpOnly; Secure; SameSite=Lax`);

// Old-style keys are JWTs and also go in Authorization; new sb_ keys go in apikey only.
function keyHeaders(key, bearer) {
  const h = { apikey: key, "content-type": "application/json" };
  if (bearer) h.authorization = "Bearer " + bearer;
  else if (key.startsWith("eyJ")) h.authorization = "Bearer " + key;
  return h;
}
async function call(base, path, { method = "POST", body, token, admin } = {}) {
  const e = env();
  const res = await fetch(e.url + base + path, {
    method,
    headers: keyHeaders(admin ? e.secret : e.anon, token),
    body: body === undefined ? undefined : JSON.stringify(body),
  }).catch(() => null);
  if (!res) return { ok: false, status: 0, data: null };
  let data = null;
  try { data = await res.json(); } catch (x) {}
  return { ok: res.ok, status: res.status, data };
}
export const auth = (path, opts) => call("/auth/v1", path, opts);
export const rest = (path, opts) => call("/rest/v1", path, Object.assign({ admin: true }, opts));

/* ---------- verifying an access token ---------- */
function b64url(s) {
  s = s.replace(/-/g, "+").replace(/_/g, "/");
  while (s.length % 4) s += "=";
  const bin = atob(s);
  return Uint8Array.from(bin, (c) => c.charCodeAt(0));
}
const part = (p) => JSON.parse(new TextDecoder().decode(b64url(p)));
let jwks = null, jwksAt = 0;
async function keys() {
  if (jwks && Date.now() - jwksAt < 36e5) return jwks;
  const r = await fetch(env().url + "/auth/v1/.well-known/jwks.json").catch(() => null);
  jwks = r && r.ok ? ((await r.json().catch(() => ({}))).keys || []) : [];
  jwksAt = Date.now();
  return jwks;
}
const checked = new Map(); // token -> claims, for tokens confirmed with Supabase directly

// Returns the token's claims if it is genuine and unexpired, otherwise null.
export async function verify(token) {
  if (!token) return null;
  const bits = token.split(".");
  if (bits.length !== 3) return null;
  let head, claims;
  try { head = part(bits[0]); claims = part(bits[1]); } catch (x) { return null; }
  const e = env();
  if (!claims.exp || claims.exp * 1000 <= Date.now() + 5000) return null;
  if (claims.iss !== e.url + "/auth/v1" || claims.aud !== "authenticated" || !claims.sub) return null;

  if (head.alg === "ES256" || head.alg === "RS256") {
    const jwk = (await keys()).find((k) => k.kid === head.kid);
    if (jwk) {
      const ec = head.alg === "ES256";
      const algo = ec ? { name: "ECDSA", namedCurve: "P-256" } : { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" };
      try {
        const key = await crypto.subtle.importKey("jwk", jwk, algo, false, ["verify"]);
        const ok = await crypto.subtle.verify(ec ? { name: "ECDSA", hash: "SHA-256" } : algo, key, b64url(bits[2]), enc.encode(bits[0] + "." + bits[1]));
        return ok ? claims : null;
      } catch (x) { /* fall through to asking Supabase */ }
    }
  }
  // Older projects sign with a shared secret we don't hold: ask Supabase, and remember the answer briefly.
  const hit = checked.get(token);
  if (hit && hit.until > Date.now()) return hit.claims;
  const r = await auth("/user", { method: "GET", token });
  if (!r.ok) return null;
  if (checked.size > 200) checked.clear();
  checked.set(token, { claims, until: Date.now() + 60e3 });
  return claims;
}

export const role = (claims) => (claims && claims.app_metadata && claims.app_metadata.role) || "student";
export const mustChange = (claims) => !!(claims && claims.app_metadata && claims.app_metadata.must_change_password);

// The signed-in user's claims for an API request, or null.
export async function who(req) { return verify(readCookie(req, AT)); }

// API requests that change things must come from our own pages.
export function sameOrigin(req) {
  const o = req.headers.get("origin");
  return !o || o === new URL(req.url).origin;
}
export const json = (data, status = 200, extra = {}) =>
  new Response(JSON.stringify(data), { status, headers: Object.assign({ "content-type": "application/json", "cache-control": "no-store" }, extra) });
