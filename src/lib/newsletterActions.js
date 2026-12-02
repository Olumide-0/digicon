"use server";

import { after } from "next/server";
import { subscribe, unsubscribeUrl } from "./newsletter";
import { sendNewsletterWelcomeEmail } from "./email";

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

// Footer "Subscribe" form. Returns { done, message } or { error }.
export async function subscribeAction(_prev, formData) {
  // Hidden "website" field: real visitors never fill it in, bots usually do.
  if (String(formData.get("website") ?? "")) return { done: true, message: "Thanks for subscribing!" };
  const email = String(formData.get("email") ?? "").trim();
  if (!EMAIL_RE.test(email) || email.length > 254) return { error: "Enter a valid email address." };

  const result = await subscribe(email);
  if (result === "already") return { done: true, message: "You're already subscribed — thanks!" };
  // Only on a new sign-up, so the form can't be used to flood someone's inbox.
  const link = unsubscribeUrl(email);
  after(() => sendNewsletterWelcomeEmail(email, link));
  return { done: true, message: "Thanks for subscribing! Check your inbox for a confirmation." };
}
