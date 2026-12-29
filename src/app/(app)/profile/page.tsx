import { KeyRound, UserRound } from "lucide-react";
import type { Metadata } from "next";
import { ActionForm } from "@/components/action-form";
import { Avatar } from "@/components/avatar";
import { PasswordInput } from "@/components/password-input";
import { PageHeader, RoleBadge, Section } from "@/components/ui";
import { requireUser } from "@/lib/auth";
import { ROLES } from "@/lib/roles";
import { changePassword, saveProfile } from "../actions";

export const metadata: Metadata = { title: "My profile" };

export default async function ProfilePage() {
  const user = await requireUser();
  const admin = user.role === "admin";
  return (
    <>
      <PageHeader title="My profile" />
      <section className="dark-panel relative mb-5 flex animate-reveal flex-wrap items-center gap-5 overflow-hidden rounded-3xl p-6">
        <div aria-hidden className="absolute -top-24 -right-16 size-72 rounded-full bg-[radial-gradient(circle,rgb(239_88_36/0.55),transparent_65%)]" />
        <Avatar name={user.name} size="size-16 text-xl! ring-4 ring-white/20" />
        <div className="relative min-w-0">
          <p className="text-2xl font-bold break-words">{user.name}</p>
          <p className="mt-0.5 mb-2 break-all text-white/85">{user.email}</p>
          <RoleBadge role={user.role} />
          <p className="mt-2 text-sm text-white/75">{ROLES[user.role].access}</p>
        </div>
      </section>
      <div className="grid items-start gap-5 lg:grid-cols-2">
        <Section title="My details" icon={UserRound} tone="green">
          <div className="p-4">
            <ActionForm action={saveProfile} submit="Save details" keep>
              <div>
                <label className="label" htmlFor="accountName">Name</label>
                <input className="input" id="accountName" name="accountName" autoComplete="name" defaultValue={user.name} required />
              </div>
              {admin ? (
                <>
                  <div>
                    <label className="label" htmlFor="accountEmail">Email for signing in</label>
                    <input className="input" id="accountEmail" name="accountEmail" type="email" autoComplete="username" defaultValue={user.email} required />
                  </div>
                  <div>
                    <label className="label" htmlFor="emailPassword">Current password (only to change the email)</label>
                    <PasswordInput id="emailPassword" name="emailPassword" autoComplete="current-password" required={false} />
                  </div>
                </>
              ) : (
                <p className="text-sm text-muted">Only an admin can change the email you sign in with.</p>
              )}
            </ActionForm>
          </div>
        </Section>
        <Section title="Change password" icon={KeyRound} tone="violet">
          <div className="p-4">
            <ActionForm action={changePassword} submit="Change password">
              <div>
                <label className="label" htmlFor="currentPassword">Current password</label>
                <PasswordInput id="currentPassword" name="currentPassword" autoComplete="current-password" />
              </div>
              <div>
                <label className="label" htmlFor="newPassword">New password</label>
                <PasswordInput id="newPassword" name="newPassword" autoComplete="new-password" minLength={8} />
              </div>
              <div>
                <label className="label" htmlFor="repeatPassword">New password again</label>
                <PasswordInput id="repeatPassword" name="repeatPassword" autoComplete="new-password" minLength={8} />
              </div>
              <p className="text-sm text-muted">At least 8 characters. Other devices are signed out.</p>
            </ActionForm>
          </div>
        </Section>
      </div>
    </>
  );
}
