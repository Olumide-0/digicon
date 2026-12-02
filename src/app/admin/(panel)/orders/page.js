import Link from "next/link";
import { requireAdmin, can } from "@/lib/admin/auth";
import { listOrders } from "@/lib/checkout/orders";
import { listUsers } from "@/lib/auth/users";
import { ORDER_STATUSES, PAYMENT_STATUSES, canShip, shippingLabel } from "@/lib/checkout/orderStatus";
import { dateLabel } from "@/lib/team/format";
import { StatCard, PlusIcon } from "@/components/admin/AdminTable";
import OrdersManager from "@/components/admin/OrdersManager";

export const metadata = { title: "Order Management" };

const PAGE_SIZE = 10;
const TZ = "Africa/Lagos";
const DAY = 864e5;
const DATE_FILTERS = [
  ["today", "Today"],
  ["7d", "Last 7 days"],
  ["30d", "Last 30 days"],
  ["year", "This year"],
];
const ymd = (d) => new Intl.DateTimeFormat("en-CA", { timeZone: TZ }).format(d);
const pick = (v, allowed) => (typeof v === "string" && allowed.includes(v) ? v : "");

function inDateRange(iso, range, now) {
  const d = new Date(iso);
  if (range === "today") return ymd(d) === ymd(now);
  if (range === "7d") return now - d <= 7 * DAY;
  if (range === "30d") return now - d <= 30 * DAY;
  if (range === "year") return ymd(d).slice(0, 4) === ymd(now).slice(0, 4);
  return true;
}

function monthNote(items) {
  const ym = (d) => new Intl.DateTimeFormat("en-CA", { year: "numeric", month: "2-digit", timeZone: TZ }).format(d);
  const now = new Date();
  const a = items.filter((x) => ym(new Date(x.createdAt)) === ym(now)).length;
  const b = items.filter((x) => ym(new Date(x.createdAt)) === ym(new Date(now.getFullYear(), now.getMonth() - 1, 15))).length;
  if (b === 0) return a ? `+${a} this month` : "None this month";
  const pct = Math.round(((a - b) / b) * 100);
  return `${pct >= 0 ? "+" : ""}${pct}% from last month`;
}

function BoxIcon() {
  return (
    <svg viewBox="0 0 48 48" className="size-10" aria-hidden>
      <path d="M24 6 40 14v20L24 42 8 34V14Z" fill="#fff3df" />
      <path d="M24 22v20L8 34V14Z" fill="#ffe2b3" />
      <path d="M8 14 24 6l16 8-16 8Z" fill="#fff8ec" />
      <path d="m15 10.5 16 8v6l-4-2v-6l-16-8Z" fill="#ffd28a" />
    </svg>
  );
}

export default async function OrdersPage({ searchParams }) {
  const admin = await requireAdmin("orders");
  const params = await searchParams;
  const [orders, users] = await Promise.all([listOrders(), listUsers()]);

  if (orders.length === 0) {
    return (
      <>
        <div className="min-h-16 border-b border-neutral-200" />
        <div className="flex flex-1 flex-col items-center px-4 pt-20 pb-24 text-center sm:pt-28">
          <span className="grid size-20 place-items-center rounded-full bg-brand">
            <BoxIcon />
          </span>
          <h2 className="mt-7 text-2xl font-bold text-black sm:text-[1.75rem]">No Orders Yet</h2>
          <p className="mt-5 max-w-[20rem] text-sm leading-relaxed text-neutral-600">
            Orders from your website and manually created orders will appear here. Start by creating a new order or wait for website orders to come in.
          </p>
          {can(admin, "orders.process") && (
            <Link href="/admin/orders/new" className="mt-7 inline-flex h-10 items-center gap-2 rounded-md bg-brand px-4 text-[13px] font-medium text-white transition hover:bg-brand-hover">
              <PlusIcon />
              Create New Order
            </Link>
          )}
        </div>
      </>
    );
  }

  const person = Object.fromEntries(users.map((u) => [u.id, u]));
  const nameOf = (o) => {
    const u = person[o.userId];
    const n = u ? `${u.firstName} ${u.lastName}`.trim() : `${o.delivery?.firstName ?? ""} ${o.delivery?.lastName ?? ""}`.trim();
    return n || o.email || "—";
  };
  const customers = [...new Map(orders.map((o) => [o.userId ?? o.email, nameOf(o)])).entries()]
    .filter(([, n]) => n !== "—")
    .sort((a, b) => a[1].localeCompare(b[1]));

  const filters = {
    q: typeof params.q === "string" ? params.q.trim().replace(/^#/, "").slice(0, 80) : "",
    status: pick(params.status, Object.keys(ORDER_STATUSES)),
    date: pick(params.date, DATE_FILTERS.map(([k]) => k)),
    customer: pick(params.customer, customers.map(([k]) => k)),
    payment: pick(params.payment, Object.keys(PAYMENT_STATUSES)),
  };
  const now = new Date();
  const words = filters.q.toLowerCase().split(/\s+/).filter(Boolean);
  const matches = orders.filter((o) => {
    const textForSearch = `${o.id} ${nameOf(o)} ${o.email ?? ""} ${o.items.map((i) => i.name).join(" ")}`.toLowerCase();
    return (
      words.every((w) => textForSearch.includes(w)) &&
      (!filters.status || o.status === filters.status) &&
      (!filters.date || inDateRange(o.createdAt, filters.date, now)) &&
      (!filters.customer || (o.userId ?? o.email) === filters.customer) &&
      (!filters.payment || o.paymentStatus === filters.payment)
    );
  });
  const pages = Math.max(1, Math.ceil(matches.length / PAGE_SIZE));
  const page = Math.min(Math.max(1, Number(params.page) || 1), pages);
  const rows = matches.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE).map((o) => ({
    id: o.id,
    products: o.items.map((i) => (i.qty > 1 ? `${i.name} ×${i.qty}` : i.name)).join(", "),
    customer: nameOf(o),
    date: dateLabel(o.createdAt),
    total: o.total,
    status: o.status,
    paymentStatus: o.paymentStatus,
    shipping: shippingLabel(o),
    canShip: canShip(o),
    courier: o.courier ?? "",
    tracking: o.trackingNumber ?? "",
    note: o.adminNote ?? "",
  }));

  const count = (fn) => orders.filter(fn).length;
  const pending = count((o) => o.status === "pending");
  const inProgress = count((o) => o.status === "processing" || o.status === "shipping");
  const completed = count((o) => o.status === "delivered");
  const stats = (
    <div className="grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4">
      <StatCard title="Total Orders" value={orders.length} note={monthNote(orders)} icon="bag" />
      <StatCard title="Pending Orders" value={pending} note={`${count((o) => o.status === "pending" && o.paymentStatus === "pending")} awaiting payment`} icon="file" />
      <StatCard title="Orders in Progress" value={inProgress} note={`${count((o) => o.status === "shipping")} out for delivery`} icon="people" />
      <StatCard title="Completed Orders" value={completed} note={`${count((o) => o.status === "cancelled")} cancelled`} icon="check" />
    </div>
  );

  return (
    <OrdersManager
      key={`${page}-${filters.q}-${filters.status}-${filters.date}-${filters.customer}-${filters.payment}`}
      rows={rows}
      stats={stats}
      filters={filters}
      customers={customers.slice(0, 30)}
      dateFilters={DATE_FILTERS}
      page={page}
      pages={pages}
      total={matches.length}
      from={(page - 1) * PAGE_SIZE + 1}
      shippableOrders={orders.filter(canShip).slice(0, 200).map((o) => ({ value: o.id, label: `#${o.id}`, meta: nameOf(o) }))}
      may={{ status: can(admin, "orders.status"), edit: can(admin, "orders.edit"), process: can(admin, "orders.process") }}
    />
  );
}
