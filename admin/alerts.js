// Word to the owner outside the dashboard: Telegram and email.
//
// Telegram: Runtime secrets TELEGRAM_BOT_TOKEN (from @BotFather) and
// TELEGRAM_CHAT_ID (the owner's chat with the bot). Bot API sendMessage,
// HTML formatting (core.telegram.org/bots/api).
// Email: Resend, the key the site already uses (RESEND_API_KEY), from
// EMAIL_FROM, to ALERT_EMAIL_TO when set, else the site's own address
// (CONTACT_EMAIL in src/lib/contact.ts, forwarded to the owner).
// A channel without its settings answers "off" and is shown so on the page.
// No key is ever written into a message, a log or the page.

const SITE_ADDRESS = "info@sfrtna.com";
const DEFAULT_FROM = "سفرتنا <no-reply@sfrtna.com>";

export const escapeHtml = (s) => String(s ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

export function channels(env) {
  return {
    telegram: Boolean(env?.TELEGRAM_BOT_TOKEN && env?.TELEGRAM_CHAT_ID),
    email: Boolean(env?.RESEND_API_KEY),
    emailTo: env?.ALERT_EMAIL_TO ? "custom" : "site",
  };
}

async function sendTelegram(env, title, lines, fetcher) {
  if (!env?.TELEGRAM_BOT_TOKEN || !env?.TELEGRAM_CHAT_ID) return "off";
  const body = [`<b>${escapeHtml(title)}</b>`, ...lines.map((l) => `• ${escapeHtml(l)}`)].join("\n").slice(0, 4000);
  try {
    const res = await fetcher(`https://api.telegram.org/bot${env.TELEGRAM_BOT_TOKEN}/sendMessage`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ chat_id: env.TELEGRAM_CHAT_ID, text: body, parse_mode: "HTML", link_preview_options: { is_disabled: true } }),
      signal: AbortSignal.timeout(10_000),
    });
    const j = await res.json().catch(() => null);
    return res.ok && j?.ok ? "sent" : `error ${res.status}${j?.description ? `: ${String(j.description).slice(0, 80)}` : ""}`;
  } catch (err) {
    return `error: ${String(err?.message || err).slice(0, 80)}`;
  }
}

async function sendEmail(env, title, lines, fetcher) {
  if (!env?.RESEND_API_KEY) return "off";
  const html = `<div dir="rtl" style="font-family:Tahoma,Arial,sans-serif;font-size:15px;line-height:1.7">
<h2 style="margin:0 0 8px;font-size:18px">${escapeHtml(title)}</h2>
<ul style="margin:0;padding-inline-start:20px">${lines.map((l) => `<li>${escapeHtml(l)}</li>`).join("")}</ul>
<p style="color:#667085;font-size:13px;margin-top:14px">مركز التحكم: https://${escapeHtml(env.ADMIN_HOST || "admin.sfrtna.com")}/</p></div>`;
  try {
    const res = await fetcher("https://api.resend.com/emails", {
      method: "POST",
      headers: { Authorization: `Bearer ${env.RESEND_API_KEY}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        from: env.EMAIL_FROM || DEFAULT_FROM,
        to: [env.ALERT_EMAIL_TO || SITE_ADDRESS],
        subject: title.slice(0, 150),
        html,
        text: [title, ...lines.map((l) => `- ${l}`)].join("\n"),
      }),
      signal: AbortSignal.timeout(12_000),
    });
    return res.ok ? "sent" : `error ${res.status}`;
  } catch (err) {
    return `error: ${String(err?.message || err).slice(0, 80)}`;
  }
}

/** Sends one alert on every configured channel; returns each channel's outcome. */
export async function notify(env, title, lines, fetcher = (u, i) => fetch(u, i)) {
  const [telegram, email] = await Promise.all([sendTelegram(env, title, lines, fetcher), sendEmail(env, title, lines, fetcher)]);
  return { telegram, email };
}

const minutes = (ms) => {
  const m = Math.round(ms / 60_000);
  if (m < 1) return "أقل من دقيقة";
  if (m < 60) return `${m} دقيقة`;
  const h = Math.round(m / 6) / 10;
  return h < 48 ? `${h} ساعة` : `${Math.round(h / 24)} يوم`;
};

/** The messages a round of checks calls for (ops.js recordRun → down / stillDown / back). */
export function runMessages({ down, stillDown, back }) {
  const out = [];
  if (down.length) {
    const critical = down.some((d) => d.critical);
    out.push({
      kind: critical ? "down-critical" : "down",
      title: `${critical ? "🔴 عطل حرج" : "🟠 تحذير"} في سفرتنا: ${down.length === 1 ? down[0].name : `${down.length} فحوص فشلت`}`,
      lines: down.map((d) => `${d.name}: ${d.detail || "فشل"} (فشل ${d.fails} مرات متتالية)`),
    });
  }
  if (stillDown.length) {
    out.push({
      kind: "still-down",
      title: `⏰ ما زال معطلاً: ${stillDown.map((d) => d.name).join("، ")}`.slice(0, 150),
      lines: stillDown.map((d) => `${d.name}: ${d.detail || "فشل"}${d.since ? ` — منذ ${minutes(Date.now() - d.since)}` : ""}`),
    });
  }
  if (back.length) {
    out.push({
      kind: "recovered",
      title: `🟢 عاد للعمل: ${back.map((b) => b.name).join("، ")}`.slice(0, 150),
      lines: back.map((b) => `${b.name}${b.downFor ? ` — توقف ${minutes(b.downFor)}` : ""}`),
    });
  }
  return out;
}

/** One message for the renewals due today (ops.js renewalsDue). */
export function renewalMessage(due) {
  if (!due.length) return null;
  return {
    kind: "renewal",
    title: `📅 تجديد اشتراك قريب: ${due.map((d) => d.name).join("، ")}`.slice(0, 150),
    lines: due.map(
      (d) =>
        `${d.name}: بعد ${d.days} يوم (${d.renews})، ${d.renewal === "auto" ? "تجديد تلقائي" : "تجديد يدوي"}${d.cost !== null && d.cost !== undefined ? ` — ${d.cost} ${d.currency}` : ""}`,
    ),
  };
}
