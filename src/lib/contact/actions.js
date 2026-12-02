"use server";

import { query } from "@/lib/db";
import { sendContactNotification } from "../email";
import { validateContact } from "./validate";

const field = (formData, name) => String(formData.get(name) ?? "");

// "Contact us" form: every message is saved in the contact_messages table (so none are lost), then
// forwarded to the shop's inbox with Reply-To set to the visitor.
export async function sendContactMessage(_prev, formData) {
  // Hidden "website" field: real visitors never fill it in, bots usually do.
  if (field(formData, "website")) return { sent: true };

  const values = { name: field(formData, "name").trim(), email: field(formData, "email").trim(), message: field(formData, "message").trim() };
  const errors = validateContact(values);
  if (Object.keys(errors).length) return { errors, values };

  const [saved] = await query("INSERT INTO contact_messages (name, email, message) VALUES ($1, $2, $3) RETURNING id", [values.name, values.email, values.message]);
  if (await sendContactNotification(values)) await query("UPDATE contact_messages SET emailed = true WHERE id = $1", [saved.id]);
  return { sent: true };
}
