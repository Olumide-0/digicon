import { requireAdmin } from "@/lib/admin/auth";
import { listUsers } from "@/lib/auth/users";
import { getProducts } from "@/lib/catalog/store";
import { productInfo } from "@/lib/catalog/info";
import { discountCodes } from "@/data/discounts";
import { DELIVERY_FEE, countries } from "@/data/shipping";
import OrderComposer from "@/components/admin/OrderComposer";

export const metadata = { title: "Create New Order" };

// Admin → Order Management → Create New Order: record a phone, WhatsApp or in-store sale.
export default async function NewOrderPage() {
  await requireAdmin("orders.process");
  const [products, users] = await Promise.all([getProducts(), listUsers()]);

  return (
    <OrderComposer
      products={products.map((p) => ({
        id: p.id,
        name: p.name,
        spec: p.spec ?? "",
        sku: p.sku ?? "",
        price: p.price,
        stock: typeof p.stock === "number" ? p.stock : null,
        image: p.image ?? null,
        colors: productInfo(p).variants.map((v) => v.color).filter(Boolean),
      }))}
      customers={users
        .filter((u) => u.customerStatus !== "inactive")
        .map((u) => ({ id: u.id, name: `${u.firstName} ${u.lastName}`.trim(), email: u.email, phone: u.phone ?? "" }))}
      deliveryFee={DELIVERY_FEE}
      countries={countries}
      discounts={Object.fromEntries(Object.entries(discountCodes).map(([code, d]) => [code, d.percent]))}
    />
  );
}
