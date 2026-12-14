"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

export function LoginForm() {
  const router = useRouter();
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    setBusy(true);
    setError("");
    try {
      const r = await fetch("/api/admin/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ user: f.get("user"), password: f.get("password") }),
      });
      if (r.ok) {
        router.replace("/admin");
        router.refresh();
        return;
      }
      const j = await r.json().catch(() => ({}));
      setError(j.error || "No se pudo entrar.");
    } catch {
      setError("Sin conexión con el servidor. Vuelve a intentarlo.");
    }
    setBusy(false);
  }

  return (
    <form className="adm-login__form" onSubmit={onSubmit}>
      <p className="adm-wordmark">C+R</p>
      <h1>Panel</h1>
      <label className="adm-field">
        <span>Usuario</span>
        <input name="user" autoComplete="username" required />
      </label>
      <label className="adm-field">
        <span>Contraseña</span>
        <input name="password" type="password" autoComplete="current-password" required />
      </label>
      <button className="adm-btn adm-btn--primary" type="submit" disabled={busy} aria-busy={busy}>
        {busy ? "Entrando…" : "Entrar"}
      </button>
      <p className="adm-help adm-help--error" role="alert">
        {error}
      </p>
    </form>
  );
}
