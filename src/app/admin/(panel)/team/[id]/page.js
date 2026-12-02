import { notFound } from "next/navigation";
import { requireAdmin, can, isTeamMember } from "@/lib/admin/auth";
import { findUserById } from "@/lib/auth/users";
import { NO_ROLE, PERMISSION_GROUPS, SUPER_ADMIN, permissionsOf, roleOf } from "@/lib/team/permissions";
import { dateLabel, lastLoginLabel } from "@/lib/team/format";
import { listRoles } from "@/lib/team/store";
import TeamMemberView from "@/components/admin/TeamMemberView";

export async function generateMetadata({ params }) {
  const { id } = await params;
  const u = await findUserById(id);
  return { title: isTeamMember(u) ? `${u.firstName} ${u.lastName}`.trim() || "Team member" : "Team member" };
}

// Admin → Team Management → Team Information.
export default async function TeamMemberPage({ params }) {
  const me = await requireAdmin("team");
  const { id } = await params;
  const user = await findUserById(id);
  if (!isTeamMember(user)) notFound();

  const roles = await listRoles();
  const role = roleOf(user.teamRoleId, roles);
  const isSuper = role.id === SUPER_ADMIN.id;
  const meSuper = me.teamRole.id === SUPER_ADMIN.id;
  const isMe = user.id === me.id;
  const noAccess = role.id === NO_ROLE.id || role.active === false; // no role, or a deactivated one

  return (
    <TeamMemberView
      member={{
        id: user.id,
        name: `${user.firstName} ${user.lastName}`.trim() || "(name not set yet)",
        email: user.email,
        role: role.name,
        isSuper,
        isMe,
        status: user.teamStatus === "inactive" ? "inactive" : "active",
        added: dateLabel(user.addedToTeamAt ?? user.createdAt),
        lastLogin: lastLoginLabel(user.lastLoginAt),
        avatarUrl: user.avatar ? `/api/admin/avatar/${user.id}?v=${user.avatar.updatedAt}` : null,
        permissions: permissionsOf(user, roles),
      }}
      groups={PERMISSION_GROUPS}
      // What the viewer may do here.
      canEdit={can(me, "team.edit") && !isMe && !isSuper && !noAccess}
      canRemove={can(me, "team.remove") && !isMe && (!isSuper || meSuper)}
      grantable={meSuper ? null : me.permissions}
      editNote={
        isMe
          ? "This is you — nobody can change their own permissions."
          : noAccess
            ? role.id === NO_ROLE.id
              ? "No role yet, so only the Dashboard. Give them a role on the Team page (⋮ → Change role)."
              : `The ${role.name} role is deactivated, so they only see the Dashboard. Activate the role to restore these permissions.`
            : isSuper
            ? "Super Admins always have every permission. Change their role to Admin on the Team page to customise them."
            : !can(me, "team.edit")
              ? "You can view these permissions but not change them."
              : null
      }
    />
  );
}
