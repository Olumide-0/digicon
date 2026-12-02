"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { adminWith, isAdmin, isTeamMember } from "@/lib/admin/auth";
import { createSession } from "@/lib/auth/session";
import { createUser, findUserByEmail, findUserById, listUsers, setPassword, updateUser } from "@/lib/auth/users";
import { sendTeamInviteEmail, siteUrl } from "@/lib/email";
import { ALL_PERMISSIONS, NO_ROLE, SUPER_ADMIN, assignableRoles, normalisePermissions, permissionsOf, roleOf } from "./permissions";
import { createInvite, deleteInvite, deleteRoles, findInviteByToken, findRole, listRoles, renewInvite, saveRole, setRoleActive, updateInvite } from "./store";

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const DENIED = { error: "You don't have permission to do this. Ask a Super Admin." };
const SUPER_ONLY = { error: "Only a Super Admin can do this." };
const refresh = () => revalidatePath("/admin", "layout");
const isSuper = (u) => roleOf(u.teamRoleId).id === SUPER_ADMIN.id;

// Invite links always use the site's own address (SITE_URL), never the request's Host header.
async function origin() {
  return siteUrl();
}

// Active Super Admins other than `exceptId`. The team must always keep at least one.
async function otherActiveSuperAdmins(exceptId) {
  return (await listUsers()).filter((u) => u.id !== exceptId && isAdmin(u) && isSuper(u)).length;
}

// ── Roles (All Roles → Add New Role) ─────────────────────────────────────────
// Needs "team.edit". An Admin can only put permissions they have themselves into a role, and
// built-in roles (Super Admin, Admin) can't be changed or deleted.
export async function saveRoleAction(input) {
  const admin = await adminWith("team.edit");
  if (!admin) return DENIED;
  const roles = await listRoles();
  if (input?.id && roles.find((r) => r.id === input.id)?.builtIn) return { error: "Built-in roles can't be changed." };
  const permissions = normalisePermissions(input?.permissions);
  if (!isSuper(admin) && permissions.some((p) => !admin.permissions.includes(p))) return { error: "You can only give permissions you have yourself." };
  const res = await saveRole({ ...input, permissions, createdBy: admin.id });
  if (res.errors) return { errors: res.errors };
  refresh();
  return { role: res.role, message: input?.id ? `“${res.role.name}” updated.` : `“${res.role.name}” role created.` };
}

export async function deleteRolesAction(ids) {
  const admin = await adminWith("team.edit");
  if (!admin) return DENIED;
  const roles = await listRoles();
  const list = [...new Set(Array.isArray(ids) ? ids : [])].filter((id) => roles.some((r) => r.id === id));
  if (!list.length) return { error: "Select at least one role." };
  if (list.some((id) => roles.find((r) => r.id === id).builtIn)) return { error: "Built-in roles (Super Admin, Admin) can't be deleted." };
  const users = await listUsers();
  const inUse = list.filter((id) => users.some((u) => isTeamMember(u) && u.teamRoleId === id));
  if (inUse.length) {
    const names = inUse.map((id) => roles.find((r) => r.id === id).name).join(", ");
    return { error: `Still given to team members: ${names}. Move them to another role first.` };
  }
  await deleteRoles(list);
  refresh();
  return { message: `${list.length} ${list.length === 1 ? "role" : "roles"} deleted.` };
}

// ── Invitations ──────────────────────────────────────────────────────────────
const MAX_INVITES = 20;

// "Invite New User": one or more emails, one role. Returns { invites: [{ email, link }] } so the
// inviter can copy and share each link (emails aren't connected yet).
export async function inviteMembersAction(input) {
  const admin = await adminWith("team.invite");
  if (!admin) return DENIED;
  const emails = [...new Set((Array.isArray(input?.emails) ? input.emails : []).map((e) => String(e ?? "").trim().toLowerCase()).filter(Boolean))];
  const roleId = String(input?.roleId ?? "");

  const errors = {};
  const bad = emails.filter((e) => !EMAIL_RE.test(e));
  if (!emails.length) errors.email = "Add at least one email address";
  else if (emails.length > MAX_INVITES) errors.email = `Invite up to ${MAX_INVITES} people at a time`;
  else if (bad.length) errors.email = `Not a valid email: ${bad.join(", ")}`;
  const role = assignableRoles(await listRoles()).find((r) => r.id === roleId);
  if (!role) errors.roleId = "Choose a role";
  else if (role.id === SUPER_ADMIN.id && !isSuper(admin)) errors.roleId = "Only a Super Admin can invite another Super Admin";
  if (!errors.email) {
    const already = [];
    for (const e of emails) if (isTeamMember(await findUserByEmail(e))) already.push(e);
    if (already.length) errors.email = `Already on the team: ${already.join(", ")}`;
  }
  if (Object.keys(errors).length) return { errors };

  const base = await origin();
  const inviter = `${admin.firstName} ${admin.lastName}`.trim();
  const invites = [];
  for (const email of emails) {
    const { token } = await createInvite({ email, firstName: "", lastName: "", roleId, invitedBy: admin.id });
    const link = `${base}/admin/accept-invite?token=${token}`;
    await sendTeamInviteEmail(email, "", role.name, inviter, link);
    invites.push({ email, link });
  }
  refresh();
  return { invites, role: role.name };
}

export async function resendInviteAction(id) {
  const admin = await adminWith("team.invite");
  if (!admin) return DENIED;
  const res = await renewInvite(id);
  if (!res) return { error: "That invitation no longer exists." };
  const role = await findRole(res.invite.roleId);
  const link = `${await origin()}/admin/accept-invite?token=${res.token}`;
  await sendTeamInviteEmail(res.invite.email, res.invite.firstName, role.name, `${admin.firstName} ${admin.lastName}`.trim(), link);
  refresh();
  return { link, email: res.invite.email };
}

export async function cancelInviteAction(id) {
  if (!(await adminWith("team.invite"))) return DENIED;
  await deleteInvite(id);
  refresh();
  return { message: "Invitation cancelled." };
}

export async function changeInviteRoleAction(id, roleId) {
  const admin = await adminWith("team.invite");
  if (!admin) return DENIED;
  const role = assignableRoles(await listRoles()).find((r) => r.id === roleId);
  if (!role) return { error: "Choose a role." };
  if (role.id === SUPER_ADMIN.id && !isSuper(admin)) return SUPER_ONLY;
  await updateInvite(id, { roleId });
  refresh();
  return { message: `Invitation changed to ${role.name}.` };
}

// ── Members ──────────────────────────────────────────────────────────────────
async function member(id) {
  const user = await findUserById(id);
  return isTeamMember(user) ? user : null;
}

export async function setMemberStatusAction(ids, status) {
  const admin = await adminWith("team.edit");
  if (!admin) return DENIED;
  if (!["active", "inactive"].includes(status)) return { error: "Unknown status." };
  const list = [...new Set(Array.isArray(ids) ? ids : [])];
  if (status === "inactive" && list.includes(admin.id)) return { error: "You can't turn off your own access." };
  let changed = 0;
  for (const id of list) {
    const user = await member(id);
    if (!user) continue;
    if (isSuper(user) && !isSuper(admin)) return SUPER_ONLY;
    if (status === "inactive" && isSuper(user) && (await otherActiveSuperAdmins(id)) === 0) return { error: "At least one Super Admin must stay active." };
    await updateUser(id, { teamStatus: status });
    changed++;
  }
  refresh();
  return { message: `${changed} ${changed === 1 ? "member" : "members"} set to ${status === "active" ? "Active" : "Inactive"}.` };
}

export async function changeMemberRoleAction(id, roleId) {
  const admin = await adminWith("team.edit");
  if (!admin) return DENIED;
  const user = await member(id);
  if (!user) return { error: "That team member no longer exists." };
  const role = assignableRoles(await listRoles()).find((r) => r.id === roleId);
  if (!role) return { error: "Choose a role." };
  if (!isSuper(admin) && (isSuper(user) || role.id === SUPER_ADMIN.id || user.id === admin.id)) return SUPER_ONLY;
  if (isSuper(user) && roleId !== SUPER_ADMIN.id && (await otherActiveSuperAdmins(id)) === 0)
    return { error: "At least one active Super Admin is needed. Make someone else Super Admin first." };
  // A new role means a fresh start: the person gets exactly that role's permissions.
  await updateUser(id, { teamRoleId: roleId, permissions: undefined });
  refresh();
  return { message: `${user.firstName || user.email} is now ${role.name}.` };
}

// Team Information toggles: switch one permission on or off for an Admin.
// Super Admins always have everything; nobody edits their own permissions; an Admin with
// "team.edit" can only hand out permissions they have themselves.
export async function setMemberPermissionAction(id, permission, on) {
  const admin = await adminWith("team.edit");
  if (!admin) return DENIED;
  if (!ALL_PERMISSIONS.includes(permission)) return { error: "Unknown permission." };
  const user = await member(id);
  if (!user) return { error: "That team member no longer exists." };
  if (user.id === admin.id) return { error: "You can't change your own permissions." };
  if (isSuper(user)) return { error: "Super Admins always have every permission. Change their role to Admin first." };
  if (!isSuper(admin) && !admin.permissions.includes(permission)) return { error: "You can only give permissions you have yourself." };
  const roles = await listRoles();
  const current = permissionsOf(user, roles);
  const next = on ? [...new Set([...current, permission])] : current.filter((p) => p !== permission);
  await updateUser(id, { permissions: ALL_PERMISSIONS.filter((p) => next.includes(p)) });
  refresh();
  return { permissions: permissionsOf({ ...user, permissions: next }, roles) };
}

// Role Information → Deactivate / Activate Role. People with a deactivated role keep their
// accounts but get no permissions (Dashboard only) until it's activated again.
export async function setRoleActiveAction(id, active) {
  const admin = await adminWith("team.edit");
  if (!admin) return DENIED;
  const role = (await listRoles()).find((r) => r.id === id);
  if (!role) return { error: "That role no longer exists." };
  if (role.builtIn) return { error: "Built-in roles can't be deactivated." };
  if (admin.teamRoleId === id && !active) return { error: "You can't deactivate your own role." };
  await setRoleActive(id, Boolean(active));
  refresh();
  return { message: active ? `“${role.name}” is active again.` : `“${role.name}” deactivated. People with it now see only the Dashboard.` };
}

// Role Information → Remove from Role: the person stays on the team with no role (Dashboard
// only) until they're given another one.
export async function removeFromRoleAction(userId, roleId) {
  const admin = await adminWith("team.edit");
  if (!admin) return DENIED;
  const user = await member(userId);
  if (!user || user.teamRoleId !== roleId) return { error: "That person doesn't have this role any more." };
  if (user.id === admin.id) return { error: "You can't remove yourself from your own role." };
  if (isSuper(user) && !isSuper(admin)) return SUPER_ONLY;
  if (isSuper(user) && (await otherActiveSuperAdmins(user.id)) === 0) return { error: "At least one active Super Admin is needed." };
  await updateUser(user.id, { teamRoleId: NO_ROLE.id, permissions: undefined });
  refresh();
  return { message: `${`${user.firstName} ${user.lastName}`.trim() || user.email} was removed from this role.` };
}

// Takes away admin access. The account itself stays (they can still shop), so orders aren't lost.
export async function removeMembersAction(ids) {
  const admin = await adminWith("team.remove");
  if (!admin) return DENIED;
  const list = [...new Set(Array.isArray(ids) ? ids : [])];
  if (list.includes(admin.id)) return { error: "You can't remove yourself from the team." };
  let removed = 0;
  for (const id of list) {
    const user = await member(id);
    if (!user) continue;
    if (isSuper(user) && !isSuper(admin)) return SUPER_ONLY;
    if (isSuper(user) && isAdmin(user) && (await otherActiveSuperAdmins(id)) === 0) return { error: "At least one Super Admin must stay on the team." };
    await updateUser(id, { role: undefined, teamRoleId: undefined, teamStatus: undefined, addedToTeamAt: undefined, permissions: undefined });
    removed++;
  }
  refresh();
  return { message: `${removed} ${removed === 1 ? "member" : "members"} removed from the team.` };
}

// ── Accepting an invitation ("Welcome! Let's secure your account") ───────────
export async function acceptInviteAction(_prev, formData) {
  const token = String(formData.get("token") ?? "");
  const password = String(formData.get("password") ?? "");
  const confirmPassword = String(formData.get("confirmPassword") ?? "");
  const errors = {};
  if (password.length < 8) errors.password = "Password must be at least 8 characters";
  if (confirmPassword !== password) errors.confirmPassword = "Passwords don't match";
  if (Object.keys(errors).length) return { errors };

  const invite = await findInviteByToken(token);
  if (!invite) return { errors: { form: "This invitation is invalid or has expired. Ask for a new one." } };

  const now = new Date().toISOString();
  const teamFields = { role: "admin", teamRoleId: invite.roleId, teamStatus: "active", addedToTeamAt: now, lastLoginAt: now };
  let user = await findUserByEmail(invite.email);
  if (user) {
    // They already shop with us: same account, now with admin access and the new password.
    await setPassword(user.id, password);
  } else {
    user = await createUser({ firstName: invite.firstName, lastName: invite.lastName, phone: "", email: invite.email, password });
  }
  await updateUser(user.id, teamFields);
  await deleteInvite(invite.id);
  await createSession(user.id, false);
  redirect("/admin");
}
