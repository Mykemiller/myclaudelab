// The Curiosity Workshop: sign-in gate.
// Runs on Vercel before every request. Entry is by invitation from Myke only:
// he registers each student (Director's Office → Roster) with an email and an initial password,
// and the student must choose their own password the first time they sign in.
// Accounts live in Supabase Auth. Sessions are kept in two HttpOnly cookies (see api/_lib/supa.js).

import { AT, RT, configured, readCookie, sessionCookies, clearCookies, auth, verify, mustChange } from "./api/_lib/supa.js";

export const config = { matcher: "/((?!_vercel).*)" };

const MIN = 10;
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const next = () => new Response(null, { headers: { "x-middleware-next": "1" } });
const slow = () => new Promise((r) => setTimeout(r, 800)); // slows down guessing
function safeBack(v) {
  const s = String(v || "/");
  return s.startsWith("/") && !s.startsWith("//") && !s.startsWith("/__") ? s : "/";
}
function go(location, cookies = [], status = 303) {
  const h = new Headers({ Location: location, "cache-control": "no-store" });
  cookies.forEach((c) => h.append("set-cookie", c));
  return new Response(null, { status, headers: h });
}
const wantsPage = (req) => req.method === "GET" && (req.headers.get("accept") || "").includes("text/html");

/* ---------- pages ---------- */
const FORMS = {
  login: () => `<form method="post" action="/__login">
    <label for="em">Email</label>
    <input id="em" name="email" type="email" autocomplete="username" required autofocus>
    <label for="pw">Password</label>
    <input id="pw" name="password" type="password" autocomplete="current-password" required>
    <input type="hidden" name="back" id="back" value="/">
    <button type="submit">Come on in</button>
  </form>
  <p class="small"><a href="/__forgot">Forgot your password?</a></p>
  <script>document.getElementById("back").value = location.pathname + location.search + location.hash;</script>`,
  password: () => `<p>Welcome! Before you head in, choose your own password. At least ${MIN} characters.</p>
  <form method="post" action="/__password">${pwFields()}<button type="submit">Save and go in</button></form>
  <p class="small"><a href="/__logout">Sign out</a></p>`,
  forgot: () => `<p>Enter the email Myke registered for you. We’ll send a link to choose a new password.</p>
  <form method="post" action="/__forgot">
    <label for="em">Email</label>
    <input id="em" name="email" type="email" autocomplete="username" required autofocus>
    <button type="submit">Send the link</button>
  </form>
  <p class="small"><a href="/">Back to sign in</a></p>`,
  reset: (o) => `<p>Choose a new password. At least ${MIN} characters.</p>
  <form method="post" action="/__reset">${pwFields()}
    <input type="hidden" name="token_hash" value="${esc(o.token || "")}">
    <button type="submit">Save and go in</button>
  </form>`,
  none: () => `<p class="small"><a href="/">Back to sign in</a></p>`,
};
function pwFields() {
  return `<label for="pw">New password</label>
    <input id="pw" name="password" type="password" autocomplete="new-password" minlength="${MIN}" required autofocus>
    <label for="pw2">Type it again</label>
    <input id="pw2" name="password2" type="password" autocomplete="new-password" minlength="${MIN}" required>`;
}
function page({ msg = "", status = 200, form = "login", token = "", cookies = [] } = {}) {
  const html = `<!DOCTYPE html><html lang="en"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<meta name="robots" content="noindex">
<title>The Curiosity Workshop</title>
<link rel="icon" href="data:image/svg+xml,<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 100 100'><text y='.9em' font-size='90'>🔧</text></svg>">
<link href="https://fonts.googleapis.com/css2?family=Bricolage+Grotesque:opsz,wght@12..96,400;12..96,600&family=Patrick+Hand&family=Saira+Stencil+One&display=swap" rel="stylesheet">
<style>
*{box-sizing:border-box}
html,body{height:100%;margin:0}
body{font-family:"Bricolage Grotesque","Avenir Next","Segoe UI",system-ui,sans-serif;color:#F3EDE0;background:#0e0e10;display:grid;place-items:center;padding:20px;
  background-image:linear-gradient(rgba(10,10,12,.55),rgba(10,10,12,.85)),url(/room.webp);background-size:cover;background-position:center}
.card{width:min(420px,100%);background:rgba(24,24,28,.86);backdrop-filter:blur(8px);border-radius:14px;padding:26px;box-shadow:0 30px 60px rgba(0,0,0,.6)}
h1{font-family:"Saira Stencil One",Impact,sans-serif;font-weight:400;letter-spacing:.05em;text-transform:uppercase;margin:0 0 6px;font-size:1.9rem}
p{margin:0 0 16px;color:#d7cfbf}
p.small{margin:14px 0 0;font-size:.95rem}
a{color:#FFE7A8}
.msg{font-family:"Patrick Hand",cursive;font-size:1.2rem;color:#FFE7A8}
label{display:block;font-weight:600;margin:12px 0 6px}
input{width:100%;font:inherit;padding:11px 12px;border-radius:10px;border:2px solid #4a4a52;background:#f8f3e7;color:#24242a}
input:focus,a:focus-visible,button:focus-visible{outline:3px solid #F2B632;outline-offset:2px}
button{margin-top:16px;width:100%;font:inherit;font-weight:600;padding:12px;border:0;border-radius:10px;background:#F2B632;color:#1e1e22;cursor:pointer}
</style></head><body>
<main class="card">
  <h1>🔧 The Curiosity Workshop</h1>
  ${form === "login" ? "<p>Our family’s makerspace for learning Claude. Entry is by invitation.</p>" : ""}
  ${msg ? `<p class="msg" role="alert">${esc(msg)}</p>` : ""}
  ${(FORMS[form] || FORMS.none)({ token })}
</main></body></html>`;
  const h = new Headers({ "content-type": "text/html; charset=utf-8", "cache-control": "no-store" });
  cookies.forEach((c) => h.append("set-cookie", c));
  return new Response(html, { status, headers: h });
}

function checkNew(pw, pw2) {
  if (pw.length < MIN) return `Your password needs at least ${MIN} characters.`;
  if (pw !== pw2) return "Those two passwords don’t match.";
  return "";
}
function changeError(r) {
  const code = r.data && (r.data.error_code || r.data.code);
  if (code === "same_password") return "Pick a password that’s different from the one you were sent.";
  if (code === "weak_password") return "That password is too easy to guess. Try a longer one.";
  return "That didn’t work. Please try again.";
}
// After a password is set, clear the first-sign-in flag (only the server can) and get fresh session cookies.
async function finish(userId, appMeta, refreshToken) {
  await auth(`/admin/users/${userId}`, { method: "PUT", admin: true, body: { app_metadata: { role: (appMeta && appMeta.role) || "student", must_change_password: false } } });
  const s = await auth("/token?grant_type=refresh_token", { body: { refresh_token: refreshToken } });
  if (s.ok && s.data && s.data.access_token) return go("/", sessionCookies(s.data));
  return page({ msg: "Password saved. Sign in with your new password.", cookies: clearCookies() });
}

/* ---------- the gate ---------- */
export default async function middleware(req) {
  const url = new URL(req.url);
  const path = url.pathname;
  const post = req.method === "POST";

  // The sign-in page's background photo is the only thing visible without signing in.
  if (path === "/room.webp" || path === "/img/room.webp") return next();

  // Fail closed: without Supabase settings nobody gets in.
  if (!configured()) return page({ msg: "The workshop is locked until Myke finishes setting up sign-in.", status: 503, form: "none" });

  if (path === "/__logout") {
    const t = readCookie(req, AT);
    if (t) await auth("/logout", { token: t });
    return go("/", clearCookies());
  }

  if (path === "/__login" && post) {
    const f = await req.formData();
    const email = String(f.get("email") || "").trim().toLowerCase();
    const r = await auth("/token?grant_type=password", { body: { email, password: String(f.get("password") || "") } });
    if (!r.ok || !r.data || !r.data.access_token) {
      await slow();
      return page({ msg: "That email and password don’t match. Try again.", status: 401 });
    }
    const first = r.data.user && r.data.user.app_metadata && r.data.user.app_metadata.must_change_password;
    return go(first ? "/__password" : safeBack(f.get("back")), sessionCookies(r.data));
  }

  if (path === "/__forgot") {
    if (!post) return page({ form: "forgot" });
    const email = String((await req.formData()).get("email") || "").trim().toLowerCase();
    if (email) await auth("/recover", { body: { email } });
    await slow();
    // Same answer either way, so the page can't be used to test which emails are registered.
    return page({ msg: "If that email is registered, a link is on its way. It works once and expires in about an hour.", form: "none" });
  }

  if (path === "/__reset") {
    if (!post) {
      const token = url.searchParams.get("token_hash") || "";
      if (!token || url.searchParams.get("type") !== "recovery") return page({ msg: "That link isn’t complete. Ask for a new one.", form: "forgot" });
      // The link is only checked when the form is sent, so email scanners that open links can't use it up.
      return page({ form: "reset", token });
    }
    const f = await req.formData();
    const pw = String(f.get("password") || ""), token = String(f.get("token_hash") || "");
    const bad = checkNew(pw, String(f.get("password2") || ""));
    if (bad) return page({ msg: bad, form: "reset", token, status: 400 });
    const v = await auth("/verify", { body: { type: "recovery", token_hash: token } });
    if (!v.ok || !v.data || !v.data.access_token) return page({ msg: "That reset link has expired or was already used. Ask for a new one.", form: "forgot", status: 400 });
    const u = await auth("/user", { method: "PUT", token: v.data.access_token, body: { password: pw } });
    if (!u.ok) return page({ msg: changeError(u) + " Ask for a new link.", form: "forgot", status: 400 });
    return finish(v.data.user.id, v.data.user.app_metadata, v.data.refresh_token);
  }

  // Everything below needs a signed-in student.
  let claims = await verify(readCookie(req, AT));
  if (!claims) {
    const rt = readCookie(req, RT);
    if (rt) {
      const s = await auth("/token?grant_type=refresh_token", { body: { refresh_token: rt } });
      // Retry the same request with fresh cookies (307 keeps the method and body).
      if (s.ok && s.data && s.data.access_token) return go(path + url.search, sessionCookies(s.data), 307);
    }
    if (wantsPage(req) || path === "/__password") return page({ status: 401, cookies: rt ? clearCookies() : [] });
    return new Response("Sign in first", { status: 401, headers: { "cache-control": "no-store" } });
  }

  if (path === "/__password") {
    if (!post) return mustChange(claims) ? page({ form: "password" }) : go("/");
    const f = await req.formData();
    const pw = String(f.get("password") || "");
    const bad = checkNew(pw, String(f.get("password2") || ""));
    if (bad) return page({ msg: bad, form: "password", status: 400 });
    const u = await auth("/user", { method: "PUT", token: readCookie(req, AT), body: { password: pw } });
    if (!u.ok) return page({ msg: changeError(u), form: "password", status: 400 });
    return finish(claims.sub, claims.app_metadata, readCookie(req, RT));
  }

  // First sign-in: nothing else opens until the student chooses their own password.
  if (mustChange(claims)) return wantsPage(req) ? go("/__password") : new Response("Choose your password first", { status: 403 });

  return next();
}
