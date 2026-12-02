"use client";

import { emailsLive } from "@/data/contact";

// One of the shop's email addresses. While emailsLive is false (no email domain yet) it doesn't
// open the visitor's email app: it scrolls to the "Get in Touch" form and puts the cursor in it.
export default function ContactEmailLink({ email, className }) {
  if (emailsLive) {
    return (
      <a href={`mailto:${email}`} className={className}>
        {email}
      </a>
    );
  }
  const toForm = (e) => {
    const form = document.getElementById("get-in-touch");
    if (!form) return; // not on the Contact page: the link's href takes them there
    e.preventDefault();
    form.scrollIntoView({ behavior: "smooth", block: "center" });
    form.querySelector("input:not([type=hidden]):not([tabindex='-1']), textarea")?.focus({ preventScroll: true });
    history.replaceState(null, "", "#get-in-touch");
  };
  return (
    <a href="/contact#get-in-touch" onClick={toForm} title="Send us a message using the form below" className={className}>
      {email}
    </a>
  );
}
