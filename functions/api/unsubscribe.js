// /api/unsubscribe?e=&t=  (Rev2, 10 Dec 2026 - P29 Leader)
// GET  = show a confirm page only. NOTHING is removed on GET, because email security scanners
//        (Outlook Safe Links, Gmail/antivirus link checkers) open every link in an email and were
//        can silently unsubscribe real readers (31 GET hits on /api/unsubscribe in the 7 days to 10 Dec).
// POST = remove: either the reader pressed "Yes, unsubscribe me" (confirm=1), or the mail client sent
//        the RFC 8058 one-click request (body "List-Unsubscribe=One-Click") - that path must stay one step
//        (Gmail/Yahoo bulk-sender rules; Singapore Spam Control Act: unsubscribe must work easily).
export async function onRequest(context) {
  const { request, env } = context;
  const url = new URL(request.url);
  const email = (url.searchParams.get("e") || "").toLowerCase().trim();
  const token = url.searchParams.get("t") || "";
  if (!email) return page("Invalid unsubscribe link.", 400);
  if (!token || token !== await tok(email, env.BROADCAST_SECRET || "")) return page("This unsubscribe link is invalid.", 400);
  if (request.method !== "POST") return confirmPage(email, url.pathname + url.search);
  let body = ""; try { body = await request.text(); } catch (e) {}
  const oneClick = /List-Unsubscribe=One-Click/i.test(body);
  const confirmed = /(^|&)confirm=1(&|$)/.test(body);
  if (!oneClick && !confirmed) return confirmPage(email, url.pathname + url.search);
  let removed = false;
  if (env.DB) { try { const r = await env.DB.prepare("DELETE FROM subscribers WHERE email = ?").bind(email).run(); removed = !!(r && r.meta && r.meta.changes > 0); } catch (e) {} }
  if (removed && env.RESEND_API_KEY) { try { await farewell(env, email); } catch (e) {} }
  if (oneClick) return new Response("unsubscribed", { status: 200 });
  return page("You've been unsubscribed from AEGIS updates. Sorry to see you go — you're always welcome back at aegishumanai.com/subscribe.");
}
function esc(t){ return String(t).replace(/[&<>"]/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"}[c])); }
function confirmPage(email, action){
  return page(`Do you want to stop receiving AEGIS updates at <b>${esc(email)}</b>?<br><br>
  We send only new apps, books and results — no spam, and never more than a few emails a month.
  <form method="POST" action="${esc(action)}" style="margin:26px 0 0">
    <input type="hidden" name="confirm" value="1">
    <a href="https://aegishumanai.com/" style="display:inline-block;margin:6px;padding:12px 22px;background:#c9a24b;color:#0f1720;border-radius:10px;font-weight:700;text-decoration:none">Keep me subscribed</a>
    <button type="submit" style="margin:6px;padding:12px 22px;background:transparent;color:#c7d2dd;border:1px solid #5b6b7b;border-radius:10px;font-size:15px;cursor:pointer">Yes, unsubscribe me</button>
  </form>`);
}
async function farewell(env, email){
  const html = shell("Sorry to see you go.",
    `<p style="margin:0 0 16px">Your email has been removed from the AEGIS list — you won't hear from us again, and we've made sure of it.</p>
     <p style="margin:0 0 16px">If it wasn't what you hoped for, that's on us to earn back. No hard feelings either way — thank you for having given us a look.</p>
     <p style="margin:0 0 22px"><b>The door stays open.</b> Whenever you're curious again, you're welcome to rejoin — same promise, no spam.</p>`,
    "Rejoin anytime", "https://aegishumanai.com/subscribe");
  const FROM = env.FROM_EMAIL || "Dr Loh Kah Meng · AEGIS <aegisloh@aegishumanai.com>";
  await fetch("https://api.resend.com/emails",{method:"POST",headers:{"Authorization":"Bearer "+env.RESEND_API_KEY,"Content-Type":"application/json"},body:JSON.stringify({from:FROM,to:[email],subject:"You've left the AEGIS list — the door stays open",html,reply_to:env.REPLY_TO||"aegisloh@aegishumanai.com"})});
}
async function tok(email, secret){ const b=await crypto.subtle.digest("SHA-256", new TextEncoder().encode(email+":"+secret)); return [...new Uint8Array(b)].map(x=>x.toString(16).padStart(2,"0")).join("").slice(0,24); }
function page(msg, status=200){ return new Response(`<!doctype html><meta charset=utf-8><meta name=viewport content="width=device-width,initial-scale=1"><title>AEGIS</title><body style="font-family:-apple-system,Segoe UI,Arial,sans-serif;background:#0f1720;color:#e8eef5;display:flex;min-height:100vh;align-items:center;justify-content:center;text-align:center;padding:24px;margin:0"><div><div style="color:#c9a24b;font-weight:700;letter-spacing:3px;margin-bottom:12px">A E G I S</div><div style="max-width:46ch;line-height:1.6;color:#c7d2dd">${msg}</div></div>`,{status,headers:{"content-type":"text/html; charset=utf-8"}}); }
function shell(heading, bodyHtml, btnText, btnUrl){
  return `<table role=presentation width=100% cellpadding=0 cellspacing=0 style="background:#0f1720;margin:0;padding:0"><tr><td align=center>
  <table role=presentation width=600 cellpadding=0 cellspacing=0 style="max-width:600px;width:100%;font-family:Arial,Helvetica,sans-serif">
  <tr><td align=center style="background:#0f1720;padding:26px 24px 16px"><div style="color:#c9a24b;font-size:13px;letter-spacing:4px;font-weight:bold">A E G I S</div><div style="color:#8aa0b4;font-size:11px;letter-spacing:1px;margin-top:2px">HUMAN-AI AUGMENTING SYSTEMS</div></td></tr>
  <tr><td style="padding:0 24px"><div style="height:2px;background:linear-gradient(90deg,rgba(201,162,75,0),#c9a24b,rgba(201,162,75,0))"></div></td></tr>
  <tr><td style="background:#fff;padding:32px 34px 8px"><h1 style="color:#12202e;font-family:Georgia,serif;font-size:24px;margin:0 0 16px">${heading}</h1><div style="color:#33475b;font-size:15px;line-height:1.6">${bodyHtml}</div>
  <table role=presentation cellpadding=0 cellspacing=0 style="margin:4px 0 26px"><tr><td bgcolor="#c9a24b" style="border-radius:10px"><a href="${btnUrl}" style="display:inline-block;padding:13px 28px;color:#0f1720;font-size:15px;font-weight:bold;text-decoration:none;border-radius:10px">${btnText} &rarr;</a></td></tr></table></td></tr>
  <tr><td style="background:#fff;padding:0 34px 30px"><div style="height:1px;background:#e6ebf0;margin-bottom:14px"></div><div style="color:#c9a24b;font-size:13px;font-style:italic">AEGIS &mdash; AI augments judgment, it does not replace it.</div></td></tr>
  </table></td></tr></table>`;
}
