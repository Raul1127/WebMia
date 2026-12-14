import "@/styles/admin.css";
import { LoginForm } from "@/components/admin/LoginForm";

export const metadata = { title: "Entrar" };

export default function LoginPage() {
  return (
    <main className="adm adm-login">
      <LoginForm />
    </main>
  );
}
