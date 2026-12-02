// Outgoing email (server only).
//
// Sends through Gmail (SMTP) when GMAIL_USER and GMAIL_APP_PASSWORD are set in .env.local
// (GMAIL_APP_PASSWORD is a 16-letter Google "app password", not the normal Gmail password).
// Without them, emails are printed to the server console instead, so nothing breaks in development.
// To move to another provider later (e.g. Resend with your own domain), only change transport().
import nodemailer from "nodemailer";

const BRAND = "#ffb13b";
const INK = "#1e1e20";

function transport() {
  const user = process.env.GMAIL_USER;
  const pass = process.env.GMAIL_APP_PASSWORD?.replace(/\s+/g, "");
  if (!user || !pass) return null;
  globalThis.__digiconMailer ??= nodemailer.createTransport({ service: "gmail", auth: { user, pass } });
  return globalThis.__digiconMailer;
}

const escape = (s) =>
  String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);

// The site's address for links in emails: SITE_URL if set (e.g. https://digicon.com); on Vercel,
// the project's production address that Vercel provides; otherwise localhost while developing.
export const siteUrl = () => {
  const vercel = process.env.VERCEL_PROJECT_PRODUCTION_URL; // e.g. "digicon.vercel.app" (no https://)
  const url = process.env.SITE_URL || (vercel ? `https://${vercel}` : "http://localhost:3000");
  return url.replace(/\/$/, "");
};

// Branded HTML around plain paragraphs. blocks: strings (paragraphs) or { button: { label, href } }.
function layout(title, blocks) {
  const body = blocks
    .map((b) =>
      typeof b === "string"
        ? `<p style="margin:0 0 16px;font-size:15px;line-height:1.6;color:#3f3f46">${b}</p>`
        : `<p style="margin:24px 0"><a href="${escape(b.button.href)}" style="display:inline-block;background:${BRAND};color:#fff;font-weight:700;font-size:15px;text-decoration:none;padding:12px 28px;border-radius:10px">${escape(b.button.label)}</a></p>`
    )
    .join("");
  return `<!doctype html><html><body style="margin:0;background:#f4f4f6;font-family:Arial,Helvetica,sans-serif">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f4f4f6;padding:24px 12px"><tr><td align="center">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;background:#fff;border-radius:14px;overflow:hidden">
<tr><td style="background:${INK};padding:20px 28px;color:#fff;font-size:22px;font-weight:700;letter-spacing:-0.5px">DIGICON</td></tr>
<tr><td style="padding:32px 28px 16px">
<h1 style="margin:0 0 20px;font-size:22px;color:${INK}">${escape(title)}</h1>
${body}
</td></tr>
<tr><td style="padding:16px 28px 28px;font-size:12px;color:#a1a1aa;border-top:1px solid #f0f0f0">Digicon · Gadgets, computers and tech accessories<br>You're receiving this because you have a Digicon account.</td></tr>
</table></td></tr></table></body></html>`;
}

// Plain-text copy of the same email, for mail apps that don't show HTML.
const textOf = (title, blocks) =>
  [title, "", ...blocks.map((b) => (typeof b === "string" ? b.replace(/<br\s*\/?>/g, "\n").replace(/<a [^>]*href="([^"]+)"[^>]*>([^<]*)<\/a>/g, (_, href, label) => (label.trim() === href.trim() ? href : `${label} (${href})`)).replace(/<[^>]+>/g, "").replace(/&amp;/g, "&").replace(/&#39;/g, "'").replace(/&quot;/g, '"').replace(/&lt;/g, "<").replace(/&gt;/g, ">") : `${b.button.label}: ${b.button.href}`)), "", "— Digicon"].join("\n\n").replace(/\n{3,}/g, "\n\n");

// Returns true if the email was handed to Gmail, false if it was only printed (or failed).
export async function sendEmail({ to, subject, title, blocks, replyTo }) {
  const html = layout(title, blocks);
  const text = textOf(title, blocks);
  const mailer = transport();
  if (!mailer) {
    console.info(`\n[email not sent — add GMAIL_USER and GMAIL_APP_PASSWORD to .env.local]\nTo: ${to}\nSubject: ${subject}\n\n${text}\n`);
    return false;
  }
  try {
    await mailer.sendMail({ from: { name: process.env.EMAIL_FROM_NAME ?? "Digicon", address: process.env.GMAIL_USER }, to, subject, text, html, ...(replyTo && { replyTo }) });
    return true;
  } catch (err) {
    // Never let a mail problem break sign-in or sign-up; log it for whoever runs the site.
    console.error(`[email failed] to ${to} (${subject}): ${err.message}`);
    return false;
  }
}

export function sendPasswordResetEmail(to, firstName, link) {
  return sendEmail({
    to,
    subject: "Reset your Digicon password",
    title: "Reset your password",
    blocks: [
      `Hi ${escape(firstName)},`,
      "We received a request to reset your Digicon password. Click the button below to choose a new one.",
      { button: { label: "Reset password", href: link } },
      "This link expires in 30 minutes and can only be used once. If you didn't ask to reset your password, you can ignore this email — your password won't change.",
    ],
  });
}

export function sendWelcomeEmail(to, firstName) {
  return sendEmail({
    to,
    subject: `Welcome to Digicon, ${firstName}!`,
    title: `Thanks for joining Digicon, ${firstName}!`,
    blocks: [
      "We're so glad you're here. Your account is ready, so you can now check out faster, save your delivery address and follow every order from your account page.",
      "Looking for something new? The latest phones, tablets, laptops and accessories are waiting for you.",
      { button: { label: "Start shopping", href: siteUrl() } },
      "Thanks for choosing Digicon.",
    ],
  });
}

// when: Date of the sign-in; device: e.g. "Chrome on Windows".
export function sendSignInAlertEmail(to, firstName, when, device) {
  const time = when.toLocaleString("en-NG", { timeZone: "Africa/Lagos", dateStyle: "full", timeStyle: "short" });
  return sendEmail({
    to,
    subject: `Welcome back to Digicon, ${firstName}`,
    title: `Welcome back, ${firstName}!`,
    blocks: [
      `You just signed in to your Digicon account on <b>${escape(time)}</b>${device ? ` using <b>${escape(device)}</b>` : ""}.`,
      "Good to see you again. Your cart and orders are right where you left them.",
      { button: { label: "Continue shopping", href: siteUrl() } },
      `<b>Wasn't you?</b> Reset your password straight away at <a href="${escape(siteUrl())}/forgot-password" style="color:${BRAND}">${escape(siteUrl())}/forgot-password</a>. Resetting it signs out every device.`,
    ],
  });
}

const naira = (n) => `₦${Number(n).toLocaleString("en-NG")}`;

// Receipt once Paystack confirms the payment.
export function sendOrderPaidEmail(order) {
  if (!order) return Promise.resolve(false);
  const name = order.delivery?.firstName || "there";
  const lines = order.items.map((i) => `${escape(i.name)}${i.color ? ` (${escape(i.color)})` : ""} × ${i.qty} — <b>${naira(i.lineTotal)}</b>`).join("<br>");
  const pickup = order.delivery?.shipping === "pickup";
  return sendEmail({
    to: order.email,
    subject: `Payment received for order ${order.id}`,
    title: `Thank you, ${name}! Your payment is confirmed.`,
    blocks: [
      `We've received <b>${naira(order.total)}</b> for order <b>${escape(order.id)}</b>${order.paymentChannel ? ` (paid by ${escape(order.paymentChannel.replace(/_/g, " "))})` : ""}.`,
      lines,
      `${order.discountAmount > 0 ? `Discount: −${naira(order.discountAmount)}<br>` : ""}${pickup ? "Pick up: Free" : `Delivery: ${order.deliveryFee ? naira(order.deliveryFee) : "Free"}`}<br><b>Total paid: ${naira(order.total)}</b>`,
      pickup ? "We'll let you know as soon as your order is ready to pick up." : "We're getting your order ready and will email you when it's on its way.",
      { button: { label: "View your order", href: `${siteUrl()}/order/${order.id}` } },
      `Payment reference: ${escape(order.paymentReference ?? "")}`,
    ],
  });
}

// Newsletter sign-up confirmation, with an unsubscribe link.
export function sendNewsletterWelcomeEmail(to, unsubscribeLink) {
  return sendEmail({
    to,
    subject: "You're subscribed to Digicon updates",
    title: "You're on the list!",
    blocks: [
      "Thanks for subscribing to Digicon. We'll send you the latest deals, new releases and gadget news, and we won't spam you.",
      { button: { label: "See today's deals", href: `${siteUrl()}/deals` } },
      `Didn't sign up, or changed your mind? <a href="${escape(unsubscribeLink)}" style="color:${BRAND}">Unsubscribe</a> at any time.`,
    ],
  });
}

// "Contact us" message, to the shop's inbox: CONTACT_INBOX if set, otherwise the Gmail account the
// site sends from. Reply-To is the visitor, so the team can just press Reply.
export function sendContactNotification({ name, email, message }) {
  const to = process.env.CONTACT_INBOX || process.env.GMAIL_USER;
  if (!to) {
    console.info(`\n[contact message — no inbox set; it is saved in the contact_messages table]\nFrom: ${name} <${email}>\n\n${message}\n`);
    return Promise.resolve(false);
  }
  return sendEmail({
    to,
    replyTo: { name, address: email },
    subject: `New contact message from ${name}`,
    title: "New message from the Contact us form",
    blocks: [
      `<b>From:</b> ${escape(name)} &lt;${escape(email)}&gt;`,
      escape(message).replace(/\n/g, "<br>"),
      "Reply to this email to answer them directly.",
    ],
  });
}

export function sendTeamInviteEmail(to, firstName, roleName, inviterName, link) {
  return sendEmail({
    to,
    subject: "You've been invited to the Digicon admin",
    title: "You've been invited to the Digicon team",
    blocks: [
      `Hi${firstName ? ` ${escape(firstName)}` : ""},`,
      `${escape(inviterName)} has invited you to join the Digicon team as <b>${escape(roleName)}</b>. Click below to set your password and get started.`,
      { button: { label: "Accept invitation", href: link } },
      "This link expires in 7 days. If you weren't expecting this, you can ignore this email.",
    ],
  });
}

// "Chrome on Windows" from a User-Agent header (good enough for an alert email).
export function describeDevice(userAgent) {
  const ua = String(userAgent ?? "");
  if (!ua) return "";
  const browser = /Edg\//.test(ua) ? "Edge" : /OPR\/|Opera/.test(ua) ? "Opera" : /SamsungBrowser/.test(ua) ? "Samsung Internet" : /Firefox\//.test(ua) ? "Firefox" : /Chrome\//.test(ua) ? "Chrome" : /Safari\//.test(ua) ? "Safari" : "a web browser";
  const os = /iPhone|iPad|iPod/.test(ua) ? "iPhone/iPad" : /Android/.test(ua) ? "Android" : /Windows/.test(ua) ? "Windows" : /Mac OS X|Macintosh/.test(ua) ? "Mac" : /Linux/.test(ua) ? "Linux" : "";
  return os ? `${browser} on ${os}` : browser;
}
