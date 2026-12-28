import Link from "next/link";
import { redirect } from "next/navigation";
import { getActor } from "@/lib/session";
import { LoginForm } from "@/components/login-form";
import { ThemeToggle } from "@/components/theme-toggle";

export default async function LoginPage() {
  if (await getActor()) redirect("/dashboard");

  return (
    <div className="relative flex min-h-screen flex-col items-center justify-center gap-6 p-4">
      <div className="absolute top-4 right-4">
        <ThemeToggle />
      </div>
      <Link href="/" className="flex items-center gap-2.5">
        <span className="grid h-9 w-9 place-items-center rounded-lg bg-indigo-600 text-sm font-bold text-white">
          SM
        </span>
        <span className="text-lg font-semibold tracking-tight">School Management System</span>
      </Link>
      <LoginForm />
    </div>
  );
}
