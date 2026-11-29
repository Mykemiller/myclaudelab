// Director's Office → Roster. Only the Director (app_metadata.role = "director") can use this.
//   GET    list every registered student
//   POST   { name, email, password }  register a student; they must change the password on first sign-in
//   PATCH  { id, status }             "disabled" blocks sign-in, "active" lets them back in
// Initial passwords pass straight to Supabase Auth. They are never stored, logged or returned.
import { who, role, auth, rest, json, sameOrigin } from "../_lib/supa.js";

export const config = { runtime: "edge" };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const FIELDS = "id,display_name,email,role,status,invited_at,first_login_at,last_seen_at";

export default async function handler(req) {
  const c = await who(req);
  if (!c) return json({ error: "Sign in first" }, 401);
  if (role(c) !== "director") return json({ error: "Only the Director can open the roster" }, 403);

  if (req.method === "GET") {
    const r = await rest(`/profiles?select=${FIELDS}&order=display_name.asc`, { method: "GET" });
    return r.ok ? json({ students: r.data || [] }) : json({ error: "Couldn't load the roster" }, 502);
  }

  if (!sameOrigin(req)) return json({ error: "Wrong origin" }, 403);
  let b;
  try { b = await req.json(); } catch (x) { return json({ error: "Bad request" }, 400); }

  if (req.method === "POST") {
    const name = String(b.name || "").trim().slice(0, 60);
    const email = String(b.email || "").trim().toLowerCase();
    const password = String(b.password || "");
    if (!name) return json({ error: "Add the student's name." }, 400);
    if (!EMAIL.test(email)) return json({ error: "That email doesn't look right." }, 400);
    if (password.length < 10 || new TextEncoder().encode(password).length > 72) return json({ error: "The initial password needs 10 to 72 characters." }, 400);

    const u = await auth("/admin/users", {
      admin: true,
      body: { email, password, email_confirm: true, app_metadata: { role: "student", must_change_password: true }, user_metadata: { display_name: name } },
    });
    if (!u.ok || !u.data || !u.data.id) {
      const code = u.data && (u.data.error_code || u.data.code);
      if (code === "email_exists" || u.status === 422) return json({ error: "That email is already registered." }, 409);
      return json({ error: "Supabase didn't accept that registration." }, 502);
    }
    const p = await rest("/profiles", { body: { id: u.data.id, display_name: name, email, role: "student" } });
    if (!p.ok) {
      await auth(`/admin/users/${u.data.id}`, { method: "DELETE", admin: true }); // keep Auth and profiles in step
      return json({ error: "Couldn't save the student's profile. Nothing was registered." }, 502);
    }
    return json({ ok: true, id: u.data.id }, 201);
  }

  if (req.method === "PATCH") {
    const id = String(b.id || ""), status = String(b.status || "");
    if (!UUID.test(id) || !["active", "disabled"].includes(status)) return json({ error: "Bad request" }, 400);
    if (id === c.sub) return json({ error: "You can't disable your own account." }, 400);
    const cur = await rest(`/profiles?id=eq.${id}&select=role`, { method: "GET" });
    const target = cur.ok && Array.isArray(cur.data) ? cur.data[0] : null;
    if (!target) return json({ error: "No such student" }, 404);
    if (target.role === "director") return json({ error: "Directors can't be disabled here." }, 400);
    const a = await auth(`/admin/users/${id}`, { method: "PUT", admin: true, body: { ban_duration: status === "disabled" ? "876000h" : "none" } });
    if (!a.ok) return json({ error: "Supabase didn't accept that change." }, 502);
    await rest(`/profiles?id=eq.${id}`, { method: "PATCH", body: { status } });
    return json({ ok: true });
  }

  return json({ error: "Method not allowed" }, 405);
}
