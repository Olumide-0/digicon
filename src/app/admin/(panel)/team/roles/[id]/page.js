import { notFound } from "next/navigation";
import { requireAdmin, can, isTeamMember } from "@/lib/admin/auth";
import { listUsers } from "@/lib/auth/users";
import { listRoles } from "@/lib/team/store";
import { SUPER_ADMIN } from "@/lib/team/permissions";
import { dateLabel } from "@/lib/team/format";
import RoleDetailView from "@/components/admin/RoleDetailView";

export async function generateMetadata({ params }) {
  const { id } = await params;
  const role = (await listRoles()).find((r) => r.id === id);
  return { title: role ? `${role.name} Role` : "Role" };
}

// Admin → Team Management → All Roles → <Role> Role Information.
export default async function RolePage({ params }) {
  const me = await requireAdmin("team");
  const { id } = await params;
  const [roles, users] = await Promise.all([listRoles(), listUsers()]);
  const role = roles.find((r) => r.id === id);
  if (!role) notFound();

  const nameOf = (u) => `${u.firstName} ${u.lastName}`.trim() || u.email;
  const creator = users.find((u) => u.id === role.createdBy);
  // Super Admin also covers accounts with no role recorded (made with the setup script).
  const holders = users.filter((u) => isTeamMember(u) && (u.teamRoleId ?? SUPER_ADMIN.id) === role.id);
  const meSuper = me.teamRole.id === SUPER_ADMIN.id;

  return (
    <RoleDetailView
      role={{
        id: role.id,
        name: role.name,
        description: role.description ?? "",
        permissions: role.permissions,
        builtIn: Boolean(role.builtIn),
        active: role.active !== false,
        createdBy: role.builtIn ? "Built in" : creator ? nameOf(creator) : "—",
        modified: role.updatedAt || role.createdAt ? dateLabel(role.updatedAt ?? role.createdAt) : "—",
      }}
      users={holders
        .map((u) => ({
          id: u.id,
          name: nameOf(u),
          email: u.email,
          status: u.teamStatus === "inactive" ? "inactive" : "active",
          added: dateLabel(u.addedToTeamAt ?? u.createdAt),
          addedAt: u.addedToTeamAt ?? u.createdAt,
          isMe: u.id === me.id,
        }))
        .sort((a, b) => b.addedAt.localeCompare(a.addedAt))}
      may={{
        edit: can(me, "team.edit") && !role.builtIn,
        removeUsers: can(me, "team.edit") && (role.id !== SUPER_ADMIN.id || meSuper),
        isSuper: meSuper,
        permissions: me.permissions,
      }}
    />
  );
}
