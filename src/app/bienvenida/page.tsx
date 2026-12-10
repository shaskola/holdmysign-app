import { Suspense } from "react";
import { WelcomeForm } from "./welcome-form";

export default function WelcomePage() {
  return (
    <main className="app-column flex flex-1 flex-col gap-6 px-4 py-8">
      <Suspense>
        <WelcomeForm />
      </Suspense>
    </main>
  );
}
