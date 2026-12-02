import { requireAdmin, can, isTeamMember } from "@/lib/admin/auth";
import { listUsers } from "@/lib/auth/users";
import { listInvites, listRoles } from "@/lib/team/store";
import { SUPER_ADMIN, roleOf } from "@/lib/team/permissions";
import { StatCard } from "@/components/admin/AdminTable";
import TeamManager from "@/components/admin/TeamManager";
import { dateLabel, lastLoginLabel } from "@/lib/team/format";

export const metadata = { title: "Team Management" };

const PAGE_SIZE = 10;
const TZ = "Africa/Lagos";

function monthNote(items, dateOf) {
  const ym = (d) => new Intl.DateTimeFormat("en-CA", { year: "numeric", month: "2-digit", timeZone: TZ }).format(d);
  const now = new Date();
  const a = items.filter((x) => ym(new Date(dateOf(x))) === ym(now)).length;
  const b = items.filter((x) => ym(new Date(dateOf(x))) === ym(new Date(now.getFullYear(), now.getMonth() - 1, 15))).length;
  if (b === 0) return a ? `+${a} this month` : "None added this month";
  const pct = Math.round(((a - b) / b) * 100);
  return `${pct >= 0 ? "+" : ""}${pct}% from last month`;
}

function monthCount(items) {
  const ym = (d) => new Intl.DateTimeFormat("en-CA", { year: "numeric", month: "2-digit", timeZone: TZ }).format(d);
  const now = ym(new Date());
  return items.filter((x) => x.createdAt && ym(new Date(x.createdAt)) === now).length;
}

// Invitation links last 7 days.
const isLive = (invite) => invite.expiresAt > Date.now();

const pick = (v, allowed) => (typeof v === "string" && allowed.includes(v) ? v : "");

export default async function TeamPage({ searchParams }) {
  const me = await requireAdmin("team");
  const params = await searchParams;
  const [users, roles, invites] = await Promise.all([listUsers(), listRoles(), listInvites()]);

  // Team members + pending invitations, newest first.
  const members = users
    .filter(isTeamMember)
    .map((u) => ({
      kind: "member",
      id: u.id,
      name: `${u.firstName} ${u.lastName}`.trim() || "(name not set yet)",
      email: u.email,
      roleId: roleOf(u.teamRoleId, roles).id,
      role: roleOf(u.teamRoleId, roles).name,
      status: u.teamStatus === "inactive" ? "inactive" : "active",
      addedAt: u.addedToTeamAt ?? u.createdAt,
      added: dateLabel(u.addedToTeamAt ?? u.createdAt),
      lastLogin: lastLoginLabel(u.lastLoginAt),
      isMe: u.id === me.id,
    }));
  const pending = invites.map((i) => ({
    kind: "invite",
    id: i.id,
    name: `${i.firstName} ${i.lastName}`.trim() || "—",
    email: i.email,
    roleId: roleOf(i.roleId, roles).id,
    role: roleOf(i.roleId, roles).name,
    status: isLive(i) ? "invited" : "expired",
    addedAt: i.createdAt,
    added: dateLabel(i.createdAt),
    lastLogin: { day: isLive(i) ? "Not joined yet" : "Link expired", time: "" },
  }));
  const everyone = [...members, ...pending].sort((a, b) => b.addedAt.localeCompare(a.addedAt));

  const view = params.view === "roles" ? "roles" : "teams";
  const filters = {
    q: typeof params.q === "string" ? params.q.trim().slice(0, 80) : "",
    status: view === "teams" ? pick(params.status, ["active", "inactive", "invited"]) : "",
    role: view === "teams" ? pick(params.role, roles.map((r) => r.id)) : "",
    kind: view === "roles" ? pick(params.kind, ["assigned", "unassigned", "custom", "built-in"]) : "",
  };
  const words = filters.q.toLowerCase().split(/\s+/).filter(Boolean);
  const matches = everyone.filter((m) => {
    const text = `${m.name} ${m.email} ${m.role}`.toLowerCase();
    return (
      words.every((w) => text.includes(w)) &&
      (!filters.status || (filters.status === "invited" ? m.kind === "invite" : m.status === filters.status)) &&
      (!filters.role || m.roleId === filters.role)
    );
  });
  const pages = Math.max(1, Math.ceil(matches.length / PAGE_SIZE));
  const page = Math.min(Math.max(1, Number(params.page) || 1), pages);
  const rows = matches.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);

  const active = members.filter((m) => m.status === "active").length;
  const superCount = members.filter((m) => m.roleId === SUPER_ADMIN.id).length;
  const inactive = members.length - active;
  const stats = (
    <div className="grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4">
      <StatCard title="Total Employees" value={members.length} note={monthNote(members, (m) => m.addedAt)} icon="people" />
      <StatCard title="Active Employees" value={active} note={active === members.length ? "Everyone has access" : `${inactive} turned off`} icon="check" />
      <StatCard title="Inactive Employees" value={inactive} note={pending.length ? `${pending.length} invitation${pending.length === 1 ? "" : "s"} pending` : "No pending invitations"} icon="alarm" />
      <StatCard title="Total Roles" value={roles.length} note={`${superCount} Super Admin · ${members.length - superCount} other`} icon="folder" />
    </div>
  );

  const nameOf = Object.fromEntries(users.map((u) => [u.id, `${u.firstName} ${u.lastName}`.trim() || u.email]));
  const roleRows = roles.map((r) => ({
    id: r.id,
    name: r.name,
    description: r.description ?? "",
    permissions: r.permissions,
    builtIn: Boolean(r.builtIn),
    active: r.active !== false,
    members: members.filter((m) => m.roleId === r.id).length,
    invites: pending.filter((p) => p.roleId === r.id).length,
    createdBy: r.builtIn ? "Built in" : (nameOf[r.createdBy] ?? "—"),
    createdAt: r.createdAt ?? null,
    created: r.createdAt ? dateLabel(r.createdAt) : "—",
  }));

  let roleView = null;
  if (view === "roles") {
    const rWords = filters.q.toLowerCase().split(/\s+/).filter(Boolean);
    const rMatches = roleRows.filter(
      (r) =>
        rWords.every((w) => `${r.name} ${r.description}`.toLowerCase().includes(w)) &&
        (!filters.kind ||
          (filters.kind === "assigned" && r.members > 0) ||
          (filters.kind === "unassigned" && r.members === 0) ||
          (filters.kind === "custom" && !r.builtIn) ||
          (filters.kind === "built-in" && r.builtIn))
    );
    const rPages = Math.max(1, Math.ceil(rMatches.length / PAGE_SIZE));
    const rPage = Math.min(Math.max(1, Number(params.page) || 1), rPages);
    roleView = { rows: rMatches.slice((rPage - 1) * PAGE_SIZE, rPage * PAGE_SIZE), page: rPage, pages: rPages, total: rMatches.length, from: (rPage - 1) * PAGE_SIZE + 1 };
  }
  const custom = roleRows.filter((r) => !r.builtIn);
  const assigned = roleRows.filter((r) => r.members > 0).length;
  const newest = [...custom].sort((a, b) => b.createdAt.localeCompare(a.createdAt))[0];
  const roleStats = (
    <div className="grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4">
      <StatCard title="Total Role" value={roleRows.length} note={`${custom.length} custom + 2 built-in`} icon="bag" />
      <StatCard title="Roles Assigned" value={assigned} note="Given to at least one person" icon="file" />
      <StatCard title="Roles Unassigned" value={roleRows.length - assigned} note="Nobody has these yet" icon="people" />
      <StatCard title="Recently Added Role" value={monthCount(custom)} note={newest ? `Newest: ${newest.name}` : "No custom roles yet"} icon="alarm" />
    </div>
  );

  // "No Team Members Added Yet": only you on the team and nobody invited.
  const empty = members.length <= 1 && pending.length === 0;

  return (
    <TeamManager
      key={`${view}-${params.page ?? 1}-${filters.q}-${filters.status}-${filters.role}-${filters.kind}`}
      empty={empty}
      view={view}
      rows={rows}
      roles={roleRows}
      roleView={roleView}
      stats={view === "roles" ? roleStats : stats}
      filters={filters}
      page={view === "roles" ? roleView.page : page}
      pages={view === "roles" ? roleView.pages : pages}
      total={view === "roles" ? roleView.total : matches.length}
      from={view === "roles" ? roleView.from : (page - 1) * PAGE_SIZE + 1}
      meId={me.id}
      may={{ invite: can(me, "team.invite"), edit: can(me, "team.edit"), remove: can(me, "team.remove"), isSuper: me.teamRole.id === SUPER_ADMIN.id, permissions: me.permissions }}
    />
  );
}
