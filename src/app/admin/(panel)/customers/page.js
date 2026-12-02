import { requireAdmin, can, isTeamMember } from "@/lib/admin/auth";
import { listUsers } from "@/lib/auth/users";
import { listOrders } from "@/lib/checkout/orders";
import { dateLabel, lastLoginLabel } from "@/lib/team/format";
import { StatCard } from "@/components/admin/AdminTable";
import CustomersManager from "@/components/admin/CustomersManager";

export const metadata = { title: "Customer Management" };

const PAGE_SIZE = 10;
const TZ = "Africa/Lagos";
const DAY = 864e5;
const SIGNUP_FILTERS = [
  ["7d", "Last 7 days"],
  ["30d", "Last 30 days"],
  ["year", "This year"],
];
const ym = (d) => new Intl.DateTimeFormat("en-CA", { year: "numeric", month: "2-digit", timeZone: TZ }).format(d);
const pick = (v, allowed) => (typeof v === "string" && allowed.includes(v) ? v : "");
// Sign-up date filter (uses the clock, so kept outside the component).
function signedUpIn(iso, range) {
  const age = Date.now() - new Date(iso).getTime();
  if (range === "7d") return age <= 7 * DAY;
  if (range === "30d") return age <= 30 * DAY;
  if (range === "year") return ym(new Date(iso)).slice(0, 4) === ym(new Date()).slice(0, 4);
  return true;
}
const pct = (a, b) => (b ? Math.round((a / b) * 100) : 0);

function PersonIcon() {
  return (
    <svg viewBox="0 0 24 24" className="size-9 text-white" fill="currentColor" aria-hidden>
      <circle cx="12" cy="8.5" r="4" />
      <path d="M4.5 19.5c0-3.6 3.4-6 7.5-6s7.5 2.4 7.5 6c0 .8-.5 1.3-1.3 1.3H5.8c-.8 0-1.3-.5-1.3-1.3Z" />
    </svg>
  );
}

export default async function CustomersPage({ searchParams }) {
  const admin = await requireAdmin("orders");
  const params = await searchParams;
  const [users, orders] = await Promise.all([listUsers(), listOrders()]);

  // Customer IDs follow sign-up order across every account, so they never change.
  const numbered = [...users].sort((a, b) => a.createdAt.localeCompare(b.createdAt)).map((u, i) => [u.id, `CUST${String(i + 1).padStart(3, "0")}`]);
  const custId = Object.fromEntries(numbered);
  const customers = users.filter((u) => !isTeamMember(u));

  if (customers.length === 0) {
    return (
      <>
        <div className="min-h-16 border-b border-neutral-200" />
        <div className="flex flex-1 flex-col items-center px-4 pt-20 pb-24 text-center sm:pt-28">
          <span className="grid size-20 place-items-center rounded-full bg-brand">
            <PersonIcon />
          </span>
          <h2 className="mt-7 text-2xl font-bold text-black sm:text-[1.75rem]">You Currently Don&apos;t Have Any Customer.</h2>
          <p className="mt-5 max-w-md text-sm leading-relaxed text-neutral-600">Any customer who signs up from the main website will be shown here.</p>
        </div>
      </>
    );
  }

  const filters = {
    q: typeof params.q === "string" ? params.q.trim().slice(0, 80) : "",
    status: pick(params.status, ["active", "inactive"]),
    signup: pick(params.signup, SIGNUP_FILTERS.map(([k]) => k)),
    sort: pick(params.sort, ["id-asc", "id-desc"]),
  };
  const statusOf = (u) => (u.customerStatus === "inactive" ? "inactive" : "active");
  const words = filters.q.toLowerCase().split(/\s+/).filter(Boolean);
  let matches = customers.filter((u) => {
    const text = `${custId[u.id]} ${u.firstName} ${u.lastName} ${u.email}`.toLowerCase();
    return words.every((w) => text.includes(w)) && (!filters.status || statusOf(u) === filters.status) && (!filters.signup || signedUpIn(u.createdAt, filters.signup));
  });
  // Newest sign-ups first, unless sorted by Customer ID.
  matches = [...matches].sort((a, b) =>
    filters.sort === "id-asc" ? a.createdAt.localeCompare(b.createdAt) : filters.sort === "id-desc" ? b.createdAt.localeCompare(a.createdAt) : b.createdAt.localeCompare(a.createdAt)
  );

  const ordersBy = {};
  for (const o of orders) if (o.userId) ordersBy[o.userId] = (ordersBy[o.userId] ?? 0) + 1;

  const pages = Math.max(1, Math.ceil(matches.length / PAGE_SIZE));
  const page = Math.min(Math.max(1, Number(params.page) || 1), pages);
  const rows = matches.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE).map((u) => ({
    id: u.id,
    custId: custId[u.id],
    name: `${u.firstName} ${u.lastName}`.trim() || "—",
    email: u.email,
    phone: u.phone ?? "",
    status: statusOf(u),
    signup: dateLabel(u.createdAt),
    lastLogin: lastLoginLabel(u.lastLoginAt),
    orders: ordersBy[u.id] ?? 0,
  }));

  const now = new Date();
  const active = customers.filter((u) => statusOf(u) === "active").length;
  const inactive = customers.length - active;
  const thisMonth = customers.filter((u) => ym(new Date(u.createdAt)) === ym(now)).length;
  const lastMonth = customers.filter((u) => ym(new Date(u.createdAt)) === ym(new Date(now.getFullYear(), now.getMonth() - 1, 15))).length;
  const stats = (
    <div className="grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4">
      <StatCard title="Total Customers" value={customers.length} note={`+${thisMonth} this month`} icon="bag" />
      <StatCard title="Active Customers" value={active} note={`${pct(active, customers.length)}% of total customers`} icon="file" />
      <StatCard title="Inactive Customers" value={inactive} note={`${pct(inactive, customers.length)}% of total customers`} icon="people" />
      <StatCard
        title="New This Month"
        value={thisMonth}
        note={lastMonth ? `${thisMonth >= lastMonth ? "+" : ""}${pct(thisMonth - lastMonth, lastMonth)}% from last month` : "First sign-ups this month"}
        icon="alarm"
      />
    </div>
  );

  return (
    <CustomersManager
      key={`${page}-${filters.q}-${filters.status}-${filters.signup}-${filters.sort}`}
      rows={rows}
      stats={stats}
      filters={filters}
      signupFilters={SIGNUP_FILTERS}
      page={page}
      pages={pages}
      total={matches.length}
      from={(page - 1) * PAGE_SIZE + 1}
      may={{ edit: can(admin, "orders.edit") }}
    />
  );
}
