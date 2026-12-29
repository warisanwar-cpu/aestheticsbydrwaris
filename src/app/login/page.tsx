import type { Metadata } from "next";
import Image from "next/image";
import { redirect } from "next/navigation";
import { ActionForm } from "@/components/action-form";
import { PasswordInput } from "@/components/password-input";
import { getUser } from "@/lib/auth";
import { login } from "./actions";

export const metadata: Metadata = { title: "Sign in" };

export default async function LoginPage() {
  if (await getUser()) redirect("/");
  return (
    <main className="flex min-h-dvh items-center justify-center p-4">
      <div className="card w-full max-w-sm animate-reveal p-7">
        <Image src="/logo.webp" alt="Dr. Waris Anwar Aesthetics" width={350} height={86} priority unoptimized className="mb-6 h-auto w-full" />
        <h1 className="mb-4 text-xl font-bold">Sign in</h1>
        <ActionForm action={login} submit="Sign in">
          <div>
            <label className="label" htmlFor="email">Email</label>
            <input className="input" id="email" name="email" type="email" autoComplete="username" required />
          </div>
          <div>
            <label className="label" htmlFor="password">Password</label>
            <PasswordInput id="password" autoComplete="current-password" />
          </div>
        </ActionForm>
      </div>
    </main>
  );
}
