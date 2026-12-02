"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import {
  createPasswordResetToken,
  createUser,
  updateUser,
  findUserByEmail,
  resetPasswordWithToken,
  verifyPassword,
} from "./users";
import { createSession, deleteSession } from "./session";
import { after } from "next/server";
import { describeDevice, sendPasswordResetEmail, sendSignInAlertEmail, sendWelcomeEmail, siteUrl } from "../email";

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const PHONE_RE = /^\+?[0-9\s-]{10,17}$/;

// Only allow redirects to paths on this site (blocks "//evil.com" and full URLs).
function safeNext(value) {
  return typeof value === "string" && value.startsWith("/") && !value.startsWith("//") ? value : "/";
}

const field = (formData, name) => String(formData.get(name) ?? "");

export async function signUp(_prev, formData) {
  const values = {
    firstName: field(formData, "firstName").trim(),
    lastName: field(formData, "lastName").trim(),
    phone: field(formData, "phone").trim(),
    email: field(formData, "email").trim(),
  };
  const password = field(formData, "password");
  const confirmPassword = field(formData, "confirmPassword");

  const errors = {};
  if (!values.firstName) errors.firstName = "Enter your first name";
  if (!values.lastName) errors.lastName = "Enter your last name";
  if (!PHONE_RE.test(values.phone) || values.phone.replace(/\D/g, "").length < 10)
    errors.phone = "Enter a valid phone number";
  if (!EMAIL_RE.test(values.email)) errors.email = "Enter a valid email address";
  if (password.length < 8) errors.password = "Password must be at least 8 characters";
  if (confirmPassword !== password) errors.confirmPassword = "Passwords don't match";
  if (Object.keys(errors).length) return { errors, values };

  const user = await createUser({ ...values, password });
  if (!user) return { errors: { email: "An account with this email already exists" }, values };

  await updateUser(user.id, { lastLoginAt: new Date().toISOString() });
  await createSession(user.id, true);
  // Sent after the page has answered, so the customer never waits for the email.
  after(() => sendWelcomeEmail(user.email, user.firstName));
  redirect(safeNext(field(formData, "next")));
}

export async function signIn(_prev, formData) {
  const values = { email: field(formData, "email").trim() };
  const password = field(formData, "password");
  const remember = formData.get("remember") === "on";

  if (!EMAIL_RE.test(values.email) || !password) {
    return { errors: { form: "Enter your email address and password" }, values };
  }
  const user = await findUserByEmail(values.email);
  // Same message whether the email or the password is wrong, so accounts can't be probed.
  if (!user || !(await verifyPassword(password, user.passwordHash))) {
    return { errors: { form: "Incorrect email address or password" }, values };
  }
  // Turned off by an admin in Customer Management.
  if (user.customerStatus === "inactive") {
    return { errors: { form: "This account has been deactivated. Please contact us if you think this is a mistake." }, values };
  }

  const now = new Date();
  await updateUser(user.id, { lastLoginAt: now.toISOString() });
  await createSession(user.id, remember);
  // "Welcome back" + security notice, sent after the page has answered.
  const device = describeDevice((await headers()).get("user-agent"));
  after(() => sendSignInAlertEmail(user.email, user.firstName, now, device));
  redirect(safeNext(field(formData, "next")));
}

export async function signOut() {
  await deleteSession();
  redirect("/");
}

// Step 1: email a reset link. Always reports success, whether or not the email
// has an account, so the form can't be used to find out who is registered.
export async function requestPasswordReset(_prev, formData) {
  const email = field(formData, "email").trim();
  if (!EMAIL_RE.test(email)) return { errors: { email: "Enter a valid email address" }, values: { email } };

  let devLink;
  const token = await createPasswordResetToken(email);
  if (token) {
    // Always the site's own address (SITE_URL), never the request's Host header, which an attacker could fake.
    const link = `${siteUrl()}/reset-password?token=${token}`;
    const user = await findUserByEmail(email);
    const emailed = await sendPasswordResetEmail(user.email, user.firstName, link);
    // Email not set up (or it failed): show the link on the page while developing.
    if (!emailed && (process.env.NODE_ENV !== "production" || process.env.SHOW_RESET_LINKS === "true")) devLink = link;
  }
  return { sent: true, email, devLink };
}

// Step 2: set the new password using the token from the link.
export async function resetPassword(_prev, formData) {
  const token = field(formData, "token");
  const password = field(formData, "password");
  const confirmPassword = field(formData, "confirmPassword");

  const errors = {};
  if (password.length < 8) errors.password = "Password must be at least 8 characters";
  if (confirmPassword !== password) errors.confirmPassword = "Passwords don't match";
  if (Object.keys(errors).length) return { errors };

  if (!(await resetPasswordWithToken(token, password))) {
    return { errors: { form: "This reset link is invalid or has expired. Please request a new one." } };
  }
  redirect("/signin?reset=1");
}
