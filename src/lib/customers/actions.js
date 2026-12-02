"use server";

import { revalidatePath } from "next/cache";
import { adminWith, isTeamMember } from "@/lib/admin/auth";
import { findUserById, updateUser } from "@/lib/auth/users";
import { deleteAllSessions } from "@/lib/auth/session";

// Admin → Customer Management: turn customer accounts off (can't sign in or check out) or back on.
// Needs the "orders.edit" permission (customer details live with orders).
export async function setCustomerStatusAction(ids, status) {
  if (!(await adminWith("orders.edit"))) return { error: "You don't have permission to do this. Ask a Super Admin." };
  if (!["active", "inactive"].includes(status)) return { error: "Unknown status." };
  const list = [...new Set(Array.isArray(ids) ? ids : [])];
  let changed = 0;
  for (const id of list) {
    const user = await findUserById(id);
    if (!user || isTeamMember(user)) continue; // team accounts are managed in Team Mgt
    if ((user.customerStatus ?? "active") === status) continue;
    await updateUser(id, { customerStatus: status === "inactive" ? "inactive" : undefined });
    if (status === "inactive") await deleteAllSessions(id); // signed out everywhere at once
    changed++;
  }
  revalidatePath("/admin/customers");
  return { message: `${changed} ${changed === 1 ? "customer" : "customers"} ${status === "inactive" ? "deactivated: they can't sign in or order until re-activated" : "activated"}.` };
}
