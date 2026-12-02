import { notFound } from "next/navigation";
import { requireAdmin, can } from "@/lib/admin/auth";
import { findOrder } from "@/lib/checkout/orders";
import { findUserById } from "@/lib/auth/users";
import { listAllProducts } from "@/lib/catalog/store";
import { productInfo } from "@/lib/catalog/info";
import { findDiscount } from "@/data/discounts";
import { shippingMethods } from "@/data/shipping";
import { ORDER_STATUSES, PAYMENT_STATUSES, canShip, shippingLabel } from "@/lib/checkout/orderStatus";
import OrderDetailView from "@/components/admin/OrderDetailView";

export async function generateMetadata({ params }) {
  const { id } = await params;
  return { title: `Order ${id}` };
}

const TZ = "Africa/Lagos";
// "December 26, 2024 at 9:48pm"
const longDate = (iso) => {
  const d = new Date(iso);
  const date = new Intl.DateTimeFormat("en-US", { month: "long", day: "numeric", year: "numeric", timeZone: TZ }).format(d);
  const time = new Intl.DateTimeFormat("en-US", { hour: "numeric", minute: "2-digit", hour12: true, timeZone: TZ }).format(d).replace(" ", "").toLowerCase();
  return `${date} at ${time}`;
};
// "Dec 26, 9:48 PM"
const shortDate = (iso) => (iso ? new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric", hour: "numeric", minute: "2-digit", timeZone: TZ }).format(new Date(iso)) : null);
// "Friday, Dec 29"
const dayDate = (ymd) => (ymd ? new Intl.DateTimeFormat("en-US", { weekday: "long", month: "short", day: "numeric", timeZone: "UTC" }).format(new Date(`${ymd}T12:00:00Z`)) : null);

// Admin → Order Management → Order information.
export default async function AdminOrderPage({ params }) {
  const admin = await requireAdmin("orders");
  const { id } = await params;
  const order = await findOrder(id);
  if (!order) notFound();
  const [customer, products] = await Promise.all([order.userId ? findUserById(order.userId) : null, listAllProducts()]);

  // Each item's photo for its colour (from the catalogue, if the product still exists).
  const items = order.items.map((it) => {
    const product = products.find((p) => p.id === it.id);
    const variants = product ? productInfo(product).variants : [];
    const image = variants.find((v) => v.color === it.color)?.images?.[0] ?? product?.image ?? null;
    return { ...it, image, inShop: Boolean(product) };
  });

  const d = order.delivery ?? {};
  const pickup = d.shipping === "pickup";
  const discount = findDiscount(order.discountCode);

  return (
    <OrderDetailView
      order={{
        id: order.id,
        placed: longDate(order.createdAt),
        status: order.status,
        statusLabel: ORDER_STATUSES[order.status].label,
        shippingLabel: shippingLabel(order),
        paymentStatus: order.paymentStatus,
        paymentLabel: PAYMENT_STATUSES[order.paymentStatus],
        // Look the payment up in the Paystack dashboard by this reference.
        payment: order.paymentReference
          ? { reference: order.paymentReference, channel: order.paymentChannel?.replace(/_/g, " ") ?? null, paidAt: order.paidAt ? longDate(order.paidAt) : null }
          : null,
        canShip: canShip(order),
        items,
        customer: {
          name: `${d.firstName ?? customer?.firstName ?? ""} ${d.lastName ?? customer?.lastName ?? ""}`.trim() || "—",
          phone: d.phone || customer?.phone || "—",
          email: order.email || customer?.email || "—",
          method: shippingMethods[d.shipping]?.label ?? "—",
          address: pickup
            ? [shippingMethods.pickup.note]
            : [d.company, d.address, [d.city, d.state].filter(Boolean).join(", "), d.country].filter(Boolean),
        },
        summary: {
          subtotal: order.subtotal ?? items.reduce((s, i) => s + i.lineTotal, 0),
          discountLabel: discount ? `Discount (${discount.percent}%)` : "Discount",
          discount: order.discountAmount ?? 0,
          shipping: order.deliveryFee ?? 0,
          total: order.total,
        },
        shipment: {
          carrier: order.courier ?? "",
          tracking: order.trackingNumber ?? "",
          placedAt: shortDate(order.createdAt),
          shippedAt: shortDate(order.shippedAt),
          expected: dayDate(order.expectedDelivery),
          expectedShort: order.expectedDelivery ? dayDate(order.expectedDelivery).split(", ")[1] : null,
          deliveredAt: shortDate(order.deliveredAt),
          updatedAt: shortDate(order.updatedAt ?? order.shippedAt),
        },
        note: order.adminNote ?? "",
      }}
      may={{ status: can(admin, "orders.status") }}
    />
  );
}
