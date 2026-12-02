import { requireAdmin } from "@/lib/admin/auth";
import ComingSoon from "@/components/admin/ComingSoon";

export const metadata = { title: "Create New Order" };

export default async function Page() {
  await requireAdmin("orders.process");
  return <ComingSoon title="Create New Order" text="Creating orders by hand (e.g. phone or in-store sales) is the next screen to build. Send the design and it will appear here." />;
}
