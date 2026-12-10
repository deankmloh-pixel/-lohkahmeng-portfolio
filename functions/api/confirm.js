// /api/confirm?e=&t=  (double opt-in, Rev1 10 Dec 2026 - P29 Leader)
// GET  = page with a "Yes, confirm" button only (email security scanners open links; they must not confirm strangers).
// POST confirm=1 = status -> 'confirmed', then the WELCOME email (with unsubscribe link + one-click headers).
import { welcomeMail } from "./subscribe.js";
export async function onRequest(context) {
  const { request, env } = context;
  const url = new URL(request.url);
  const email = (url.searchParams.get("e") || "").toLowerCase().trim();
  const token = url.searchParams.get("t") || "";
  if (!email) return page("Invalid confirmation link.", 400);
  if (!token || token !== await tok(email, (env.BROADCAST_SECRET || "") + ":confirm")) return page("This confirmation link is invalid.", 400);
  let body = ""; if (request.method === "POST") { try { body = await request.text(); } catch (e) {} }
  if (request.method !== "POST" || !/(^|&)confirm=1(&|$)/.test(body)) {
    return page(`Please confirm that <b>${esc(email)}</b> should receive AEGIS updates &mdash; a short note when a new app goes live, nothing else.
      <form method="POST" action="${esc(url.pathname + url.search)}" style="margin:26px 0 0"><input type="hidden" name="confirm" value="1">
      <button type="submit" style="padding:13px 26px;background:#c9a24b;color:#0f1720;border:0;border-radius:10px;font-size:15px;font-weight:700;cursor:pointer">Yes, confirm my subscription</button></form>
      <p style="font-size:13px;color:#8aa0b4;margin-top:18px">Did not sign up? Just close this page &mdash; you will not be added.</p>`);
  }
  if (!env.DB) return page("Sorry, something went wrong. Please try again later.", 500);
  let row = null;
  try { row = await env.DB.prepare("SELECT name, status FROM subscribers WHERE email = ?").bind(email).first(); } catch (e) {}
  if (!row) return page("We could not find this address. You can join again at aegishumanai.com/subscribe.", 404);
  if (row.status === "confirmed") return page("You're already confirmed. Thank you!");
  await env.DB.prepare("UPDATE subscribers SET status = 'confirmed', confirmed_at = ? WHERE email = ?").bind(new Date().toISOString(), email).run();
  if (env.RESEND_API_KEY) { try { await welcomeMail(env, email, row.name || ""); } catch (e) {} }
  return page("You're confirmed &mdash; welcome to AEGIS. The next time we ship a working tool, you'll be among the first to know.");
}
function esc(t){ return String(t).replace(/[&<>"]/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"}[c])); }
async function tok(email, secret){ const b=await crypto.subtle.digest("SHA-256", new TextEncoder().encode(email+":"+secret)); return [...new Uint8Array(b)].map(x=>x.toString(16).padStart(2,"0")).join("").slice(0,24); }
function page(msg, status=200){ return new Response(`<!doctype html><meta charset=utf-8><meta name=viewport content="width=device-width,initial-scale=1"><title>AEGIS</title><body style="font-family:-apple-system,Segoe UI,Arial,sans-serif;background:#0f1720;color:#e8eef5;display:flex;min-height:100vh;align-items:center;justify-content:center;text-align:center;padding:24px;margin:0"><div><div style="color:#c9a24b;font-weight:700;letter-spacing:3px;margin-bottom:12px">A E G I S</div><div style="max-width:46ch;line-height:1.6;color:#c7d2dd">${msg}</div></div>`,{status,headers:{"content-type":"text/html; charset=utf-8"}}); }
