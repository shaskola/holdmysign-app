import { Suspense } from "react";
import { LoginForm } from "./login-form";

export default function LoginPage() {
  return (
    <main className="app-column flex flex-1 flex-col gap-4 px-4 py-6">
      <Suspense>
        <LoginForm />
      </Suspense>
    </main>
  );
}
