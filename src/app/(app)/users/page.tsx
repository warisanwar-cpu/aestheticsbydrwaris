import { QuickForm } from "@/components/quick-form";
import { asc } from "drizzle-orm";
import { ShieldCheck, Stethoscope, UserPlus, UserRound, Users } from "lucide-react";
import type { Metadata } from "next";
import { Avatar } from "@/components/avatar";
import { ActionForm } from "@/components/action-form";
import { PasswordInput } from "@/components/password-input";
import { PageHeader, RoleBadge, Section, StatTile } from "@/components/ui";
import { db } from "@/db";
import { users } from "@/db/schema";
import { requireAdmin } from "@/lib/auth";
import { ROLES, type Role } from "@/lib/roles";
import { createUser, resetPassword, setUserActive, setUserRole } from "../actions";

export const metadata: Metadata = { title: "Users" };

const roleList = Object.entries(ROLES) as [Role, (typeof ROLES)[Role]][];
const roleOptions = roleList.toReversed().map(([role, { label }]) => <option key={role} value={role}>{label}</option>);

const toneOf: Record<Role, string> = { admin: "tone-orange", doctor: "tone-violet", staff: "tone-green" };
const roleTile = {
  admin: { icon: ShieldCheck, tone: "orange" },
  doctor: { icon: Stethoscope, tone: "violet" },
  staff: { icon: UserRound, tone: "green" },
} as const;

export default async function UsersPage() {
  const admin = await requireAdmin();
  const rows = await db()
    .select({ id: users.id, name: users.name, email: users.email, role: users.role, active: users.active })
    .from(users)
    .orderBy(asc(users.name));

  return (
    <>
      <PageHeader title="Users" />
      <div className="mb-5 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatTile label="Everyone" value={rows.length} icon={Users} tone="blue" />
        {roleList.map(([role, { label }]) => (
          <StatTile key={role} label={label} value={rows.filter((user) => user.role === role).length} {...roleTile[role]} />
        ))}
      </div>
      <div className="grid items-start gap-5 xl:grid-cols-[1fr_21rem]">
        <Section title="Team" icon={Users} tone="blue">
          <ul className="grid gap-3 p-3 sm:p-4 lg:grid-cols-2">
            {rows.map((user) => (
              <li key={user.id} className={`${toneOf[user.role]} tone-soft flex flex-col gap-4 rounded-3xl border border-(--tone)/25 p-4`}>
                <div className="flex items-start gap-3">
                  <Avatar name={user.name} size="size-12" />
                  <div className="min-w-0 flex-1">
                    <p className="font-semibold break-words">{user.name}{user.id === admin.id && <span className="font-normal text-muted"> (you)</span>}</p>
                    <p className="text-sm break-all text-muted">{user.email}</p>
                    <p className="mt-2 flex items-center gap-2 text-xs font-medium">
                      <RoleBadge role={user.role} />
                      <span aria-hidden className={`size-2 rounded-full ${user.active ? "bg-leaf" : "bg-red-600"}`} />
                      {user.active ? "Can sign in" : "Blocked"}
                    </p>
                  </div>
                </div>
                <div className="mt-auto flex flex-wrap items-start gap-2 text-sm">
                  {user.id !== admin.id && (
                    <QuickForm action={setUserActive} done={user.active ? `${user.name} is blocked` : `${user.name} can sign in again`}>
                      <input type="hidden" name="id" value={user.id} />
                      <input type="hidden" name="active" value={String(!user.active)} />
                      <button className="btn btn-sm">{user.active ? "Block" : "Unblock"}</button>
                    </QuickForm>
                  )}
                {user.id !== admin.id && (
                  <details className="open:basis-full">
                    <summary className="btn btn-sm">Change role</summary>
                    <QuickForm action={setUserRole} done="Role changed" className="mt-3 flex flex-wrap items-center gap-2">
                      <input type="hidden" name="id" value={user.id} />
                      <select key={user.role} className="input w-auto" name="role" defaultValue={user.role} aria-label={`Role of ${user.name}`}>{roleOptions}</select>
                      <button className="btn">Save role</button>
                    </QuickForm>
                  </details>
                )}
                <details className="open:basis-full">
                  <summary className="btn btn-sm">Change password</summary>
                  <ActionForm action={resetPassword.bind(null, user.id)} submit="Save" className="mt-3 flex flex-wrap items-center gap-2">
                    <PasswordInput autoComplete="new-password" minLength={8} placeholder="New password" aria-label={`New password for ${user.name}`} />
                  </ActionForm>
                </details>
                </div>
              </li>
            ))}
          </ul>
        </Section>

        <Section title="Add user" icon={UserPlus}>
          <div className="p-4">
            <ActionForm action={createUser} submit="Add user">
              <div>
                <label className="label" htmlFor="name">Name</label>
                <input className="input" id="name" name="name" required />
              </div>
              <div>
                <label className="label" htmlFor="email">Email</label>
                <input className="input" id="email" name="email" type="email" autoComplete="off" required />
              </div>
              <div>
                <label className="label" htmlFor="password">Password</label>
                <PasswordInput id="password" autoComplete="new-password" minLength={8} />
              </div>
              <div>
                <label className="label" htmlFor="role">Role</label>
                <select className="input" id="role" name="role" defaultValue="staff">
                  {roleOptions}
                </select>
              </div>
            </ActionForm>
            <dl className="mt-5 space-y-3 border-t border-line pt-4 text-sm">
              {roleList.map(([role, { access }]) => (
                <div key={role}>
                  <dt><RoleBadge role={role} /></dt>
                  <dd className="mt-1 text-muted">{access}</dd>
                </div>
              ))}
            </dl>
          </div>
        </Section>
      </div>
    </>
  );
}
