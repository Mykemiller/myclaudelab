// Who is signed in: name, email and role for the page. Also records first sign-in and last seen.
import { who, rest, role, json } from "./_lib/supa.js";

export const config = { runtime: "edge" };

export default async function handler(req) {
  const c = await who(req);
  if (!c) return json({ error: "Sign in first" }, 401);
  const r = await rest(`/profiles?id=eq.${c.sub}&select=display_name,first_login_at`, { method: "GET" });
  const p = r.ok && Array.isArray(r.data) ? r.data[0] : null;
  if (p) {
    const now = new Date().toISOString();
    await rest(`/profiles?id=eq.${c.sub}`, { method: "PATCH", body: p.first_login_at ? { last_seen_at: now } : { last_seen_at: now, first_login_at: now } });
  }
  return json({ id: c.sub, email: c.email || "", name: (p && p.display_name) || String(c.email || "").split("@")[0], role: role(c) });
}
