// Triggered by a Postgres trigger on every INSERT into public.questions
// (the "יש לך שאלה?" form on the site). Emails the question via Gmail SMTP.

import { SMTPClient } from "https://deno.land/x/denomailer@1.6.0/mod.ts";

const WEBHOOK_SECRET = Deno.env.get("WEBHOOK_SECRET");
const GMAIL_USER = Deno.env.get("GMAIL_USER")!;
const GMAIL_APP_PASSWORD = Deno.env.get("GMAIL_APP_PASSWORD")!;
const RECIPIENTS = ["o.woolfson@gmail.com"];

// Keep ASCII-only: denomailer corrupts long Hebrew subjects (see send-order-email).
const SUBJECT = "Flow Mama - New Question";

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

Deno.serve(async (req) => {
  if (!WEBHOOK_SECRET || req.headers.get("x-webhook-secret") !== WEBHOOK_SECRET) {
    return new Response("unauthorized", { status: 401 });
  }

  let q: Record<string, unknown> | undefined;
  try {
    q = (await req.json()).record;
  } catch {
    return new Response("bad request", { status: 400 });
  }
  if (!q) return new Response("no record in payload", { status: 400 });

  const name = String(q.name ?? "");
  const contact = String(q.contact ?? "").trim();
  const message = String(q.message ?? "");
  const isEmail = /^[^\s@<>,;:"]+@[^\s@<>,;:"]+\.[^\s@<>,;:"]+$/.test(contact);

  const html = `<div dir="rtl" style="font-family:Arial,sans-serif;font-size:16px;color:#54423B;">
<h2 style="color:#35557F;">שאלה חדשה מהאתר</h2>
<p><b>שם:</b> ${escapeHtml(name)}</p>
<p><b>טלפון או אימייל:</b> <span dir="ltr">${escapeHtml(contact)}</span></p>
<p style="background:#F9E8DF;border-radius:16px;padding:16px;white-space:pre-line;">${escapeHtml(message)}</p>
${isEmail ? "<p>אפשר להשיב ישירות למייל הזה, והתשובה תגיע ללקוחה.</p>" : ""}
</div>`;

  const client = new SMTPClient({
    connection: {
      hostname: "smtp.gmail.com",
      port: 465,
      tls: true,
      auth: { username: GMAIL_USER, password: GMAIL_APP_PASSWORD },
    },
  });
  try {
    await client.send({
      from: GMAIL_USER,
      to: RECIPIENTS,
      ...(isEmail ? { replyTo: contact } : {}),
      subject: SUBJECT,
      html,
    });
  } finally {
    await client.close();
  }
  return new Response("ok", { status: 200 });
});
