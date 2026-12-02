// Admin permissions (shared by server and browser code).
//
// Roles:
//   Super Admin (built in): every permission, always (can't be switched off or edited).
//   Admin (built in):       every Product, Order and Inventory permission, no Team ones.
//   Custom roles:           made in Team Mgt → All Roles → Add New Role, with their own permissions.
// A member gets their role's permissions; the toggles on their Team Information page can adjust
// that one person (changing their role resets them to the new role's permissions).
// A section (sidebar item) is open when the person has at least one permission in its group.
// The Dashboard is open to every team member.

export const PERMISSION_GROUPS = [
  {
    key: "products",
    title: "Product Management",
    short: "Products",
    items: [
      { key: "products.create", label: "Allows the user to add new products to the system." },
      { key: "products.edit", label: "Enables the user to modify existing product information." },
      { key: "products.status", label: "Grants access to make status or bulk updates to product records." },
      { key: "products.delete", label: "Provides the ability to remove products from the system." },
    ],
  },
  {
    key: "orders",
    title: "Order Management",
    short: "Orders",
    items: [
      { key: "orders.process", label: "Allows the user to initiate and process new orders." },
      { key: "orders.edit", label: "Enables changes to existing order information, such as customer details or order items." },
      { key: "orders.status", label: "Permits status updates or batch changes to order records." },
      { key: "orders.delete", label: "Grants the ability to archive or permanently remove orders from the system." },
    ],
  },
  {
    key: "team",
    title: "Team Management",
    short: "Team",
    items: [
      { key: "team.invite", label: "Allows the role to invite or add new team members into the admin panel." },
      { key: "team.edit", label: "Enables changes to team member information, such as updating roles or contact details." },
      { key: "team.remove", label: "Provides the ability to remove team members from the system." },
    ],
  },
  {
    key: "inventory",
    title: "Inventory Management",
    short: "Inventory",
    items: [
      { key: "inventory.restock", label: "Grants the ability to restock products" },
      { key: "inventory.update", label: "Can update inventory stock levels" },
      { key: "inventory.remove", label: "Allows the removal of products that are no longer relevant or in use." },
    ],
  },
];
export const ALL_PERMISSIONS = PERMISSION_GROUPS.flatMap((g) => g.items.map((i) => i.key));
const ADMIN_DEFAULT = ALL_PERMISSIONS.filter((p) => !p.startsWith("team."));

export const SUPER_ADMIN = { id: "super-admin", name: "Super Admin", description: "Every permission, including inviting and managing the team. Can't be changed.", permissions: ALL_PERMISSIONS, builtIn: true };
export const ADMIN = { id: "admin", name: "Admin", description: "Products, orders and inventory — everything except managing the team.", permissions: ADMIN_DEFAULT, builtIn: true };
export const BUILT_IN_ROLES = [SUPER_ADMIN, ADMIN];
// After "Remove from Role": still on the team, but only the Dashboard until given a new role.
export const NO_ROLE = { id: "no-role", name: "No role", description: "Dashboard only until given a role", permissions: [], builtIn: true, hidden: true };

// Accepts old section keys ("orders") as "every Orders permission"; drops anything unknown.
export function normalisePermissions(list) {
  const set = new Set();
  for (const p of Array.isArray(list) ? list : []) {
    if (ALL_PERMISSIONS.includes(p)) set.add(p);
    else for (const q of ALL_PERMISSIONS) if (q.startsWith(`${p}.`)) set.add(q);
  }
  return ALL_PERMISSIONS.filter((p) => set.has(p));
}

// roles: every role (built-in + custom, from listRoles()). No role recorded (accounts made admin
// with the setup script) = Super Admin; a role that no longer exists = Admin.
export const roleOf = (id, roles = BUILT_IN_ROLES) =>
  id == null ? SUPER_ADMIN : id === NO_ROLE.id ? NO_ROLE : (roles.find((r) => r.id === id) ?? ADMIN);

// Roles that can be given to people right now (not deactivated).
export const assignableRoles = (roles) => roles.filter((r) => r.active !== false && !r.hidden);

// A team member's actual permissions: Super Admin = all; otherwise their own adjusted list, or their role's.
export function permissionsOf(user, roles = BUILT_IN_ROLES) {
  const role = roleOf(user?.teamRoleId, roles);
  if (role.id === SUPER_ADMIN.id) return ALL_PERMISSIONS;
  // A deactivated role gives no permissions (Dashboard only) until it is activated again.
  if (role.active === false || role.id === NO_ROLE.id) return [];
  return Array.isArray(user?.permissions) ? normalisePermissions(user.permissions) : role.permissions;
}

// "products" (a whole section: any permission in it) or "products.edit" (one permission).
export const hasPermission = (list, permission) =>
  !permission || (permission.includes(".") ? list.includes(permission) : list.some((p) => p.startsWith(`${permission}.`)));

// Which section each admin page belongs to (longest match wins).
export const SECTION_PERMISSION = [
  ["/admin/products", "products"],
  ["/admin/categories", "products"],
  ["/admin/orders", "orders"],
  ["/admin/inventory", "inventory"],
  ["/admin/team", "team"],
  ["/admin/customers", "orders"],
];
export const permissionFor = (pathname) => SECTION_PERMISSION.find(([p]) => pathname.startsWith(p))?.[1] ?? null;
