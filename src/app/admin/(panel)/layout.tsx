import "@/styles/admin.css";
import { redirect } from "next/navigation";
import { isAdmin } from "@/lib/auth";
import { AdminBar } from "@/components/admin/AdminBar";

export const dynamic = "force-dynamic";
export const metadata = { title: "Panel C+R" };

export default async function PanelLayout({ children }: { children: React.ReactNode }) {
  if (!(await isAdmin())) redirect("/admin/login");
  return (
    <div className="adm">
      <AdminBar />
      <main className="adm-main">{children}</main>
    </div>
  );
}
