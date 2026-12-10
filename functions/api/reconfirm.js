// POST /api/reconfirm {secret, limit?}  (Rev1 10 Dec 2026 - P29 Leader, Owner approved 08:36 SGT)
// ONE-TIME list clean-up: every row with status 'pending' that has not yet been asked gets ONE
// "Please confirm you want AEGIS updates" email. Rows are never deleted: anyone who does not confirm simply
// stays 'pending' and gets no broadcasts. Protected by BROADCAST_SECRET. Safe to run again: already-asked rows are skipped.
// Rev2 10 Dec 09:10: first run asked 50 then failed 34 = Cloudflare's 50-subrequest limit per call. Now max 40 per call,
// 0.6 s between emails (Resend rate limit), and a refused email is counted as failed and NOT marked asked.
import { confirmMail } from "./subscribe.js";
export async function onRequestPost(context) {
  const { request, env } = context;
  try {
    let b = {}; try { b = await request.json(); } catch (e) {}
    if (!env.BROADCAST_SECRET || (b.secret || "") !== env.BROADCAST_SECRET) return json({ ok:false, error:"unauthorized" }, 401);
    if (!env.DB || !env.RESEND_API_KEY) return json({ ok:false, error:"not configured" }, 500);
    const limit = Math.min(Math.max(parseInt(b.limit || "40", 10) || 40, 1), 40);
    const { results } = await env.DB.prepare(
      "SELECT email, name FROM subscribers WHERE status = 'pending' AND reconfirm_sent_at IS NULL ORDER BY created_at LIMIT ?").bind(limit).all();
    let sent = 0, failed = 0, firstError = "";
    for (const s of (results || [])) {
      try { await confirmMail(env, s.email, s.name || "", true);
            await env.DB.prepare("UPDATE subscribers SET reconfirm_sent_at = ? WHERE email = ?").bind(new Date().toISOString(), s.email).run();
            sent++; } catch (e) { failed++; if (!firstError) firstError = String(e).slice(0, 200); }
      await new Promise(res => setTimeout(res, 600));
    }
    const left = await env.DB.prepare("SELECT COUNT(*) AS n FROM subscribers WHERE status = 'pending' AND reconfirm_sent_at IS NULL").first();
    return json({ ok:true, asked: sent, failed, first_error: firstError, still_to_ask: left ? left.n : null });
  } catch (e) { return json({ ok:false, error:String(e) }, 500); }
}
function json(o, s=200){ return new Response(JSON.stringify(o), { status:s, headers:{ "content-type":"application/json" } }); }
