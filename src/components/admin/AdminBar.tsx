"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";

export function AdminBar() {
  const path = usePathname();
  const router = useRouter();
  const tab = path.startsWith("/admin/collage") ? "collage" : "days";

  async function logout() {
    await fetch("/api/admin/logout", { method: "POST" });
    router.replace("/admin/login");
    router.refresh();
  }

  return (
    <header className="adm-bar">
      <Link href="/admin" className="adm-wordmark" aria-label="Panel C+R, inicio">
        C+R
      </Link>
      <nav className="adm-tabs" aria-label="Secciones del panel">
        <Link href="/admin" aria-current={tab === "days" ? "page" : undefined}>
          Días
        </Link>
        <Link href="/admin/collage" aria-current={tab === "collage" ? "page" : undefined}>
          Collage
        </Link>
      </nav>
      <div className="adm-bar__end">
        <a href="/" target="_blank" rel="noopener" className="adm-link">
          Ver su página
        </a>
        <button type="button" className="adm-btn" onClick={logout}>
          Salir
        </button>
      </div>
    </header>
  );
}
