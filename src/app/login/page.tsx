import { CalendarCheck, ClipboardPlus, MapPin, MessagesSquare, ShieldCheck } from "lucide-react";
import type { Metadata } from "next";
import Image from "next/image";
import { redirect } from "next/navigation";
import { ActionForm } from "@/components/action-form";
import { PasswordInput } from "@/components/password-input";
import { getUser } from "@/lib/auth";
import { getClinic } from "@/lib/settings";
import { login } from "./actions";

export const metadata: Metadata = { title: "Sign in" };

const points = [
  { icon: MessagesSquare, text: "WhatsApp inquiries, live" },
  { icon: CalendarCheck, text: "Appointments and visits" },
  { icon: ClipboardPlus, text: "Patient records and prescriptions" },
];

export default async function LoginPage() {
  if (await getUser()) redirect("/");
  const clinic = await getClinic();
  return (
    <main className="flex min-h-dvh items-center justify-center p-4 sm:p-6">
      <div className="grid w-full max-w-5xl animate-reveal overflow-hidden rounded-[2rem] bg-white shadow-2xl ring-1 ring-brand-500/25 lg:grid-cols-[1.1fr_1fr]">
        <section className="relative isolate flex flex-col justify-between gap-10 overflow-hidden bg-[linear-gradient(145deg,#d9480f,#b53a0c_55%,#7c2607)] p-6 text-white sm:p-10 lg:min-h-[36rem]">
          <div aria-hidden className="absolute -top-28 -right-24 -z-10 size-80 rounded-full bg-gold/35 blur-3xl" />
          <div aria-hidden className="absolute -bottom-32 -left-24 -z-10 size-96 rounded-full bg-brand-500/50 blur-3xl" />
          <div aria-hidden className="absolute -right-20 -bottom-20 -z-10 size-72 rounded-full border-[2.5rem] border-white/8" />
          <span className="self-start rounded-3xl bg-white px-5 py-4 shadow-xl">
            <Image src="/logo.webp" alt="Dr. Waris Anwar Aesthetics" width={350} height={86} priority unoptimized className="h-auto w-56 sm:w-72" />
          </span>
          <div className="hidden lg:block">
            <p className="text-4xl leading-tight font-bold tracking-tight">Every client, visit and prescription in one place.</p>
            <ul className="mt-7 space-y-3.5">
              {points.map(({ icon: Icon, text }) => (
                <li key={text} className="flex items-center gap-3 font-medium">
                  <span aria-hidden className="grid size-10 place-items-center rounded-2xl bg-white/18"><Icon size={19} /></span>
                  {text}
                </li>
              ))}
            </ul>
          </div>
          <p className="hidden items-center gap-2 text-sm lg:flex"><MapPin size={16} aria-hidden /> {clinic.address}</p>
        </section>

        <section className="flex flex-col justify-center bg-gradient-to-b from-white to-brand-50 p-6 sm:p-10">
          <div aria-hidden className="mb-5 h-1.5 w-16 rounded-full bg-gradient-to-r from-brand-500 to-gold" />
          <h1 className="text-3xl font-bold tracking-tight">Welcome back</h1>
          <p className="mt-1.5 mb-7 text-muted">Sign in to open the clinic&apos;s records.</p>
          <ActionForm action={login} submit="Sign in" className="space-y-5" wide>
            <div>
              <label className="label" htmlFor="email">Email</label>
              <input className="input min-h-12!" id="email" name="email" type="email" autoComplete="username" required />
            </div>
            <div>
              <label className="label" htmlFor="password">Password</label>
              <PasswordInput id="password" autoComplete="current-password" />
            </div>
          </ActionForm>
          <p className="mt-7 flex items-center gap-2 text-sm text-muted"><ShieldCheck size={17} aria-hidden className="shrink-0 text-brand-600" /> For the clinic&apos;s team only. Ask an admin if you cannot sign in.</p>
        </section>
      </div>
    </main>
  );
}
