import { asc } from "drizzle-orm";
import { UserPlus, Users } from "lucide-react";
import type { Metadata } from "next";
import { Avatar } from "@/components/avatar";
import { ActionForm } from "@/components/action-form";
import { PasswordInput } from "@/components/password-input";
import { PageHeader, RoleBadge, Section } from "@/components/ui";
import { db } from "@/db";
import { users } from "@/db/schema";
import { requireAdmin } from "@/lib/auth";
import { ROLES, type Role } from "@/lib/roles";
import { createUser, resetPassword, setUserActive, setUserRole } from "../actions";

export const metadata: Metadata = { title: "Users" };

const roleList = Object.entries(ROLES) as [Role, (typeof ROLES)[Role]][];
const roleOptions = roleList.toReversed().map(([role, { label }]) => <option key={role} value={role}>{label}</option>);

export default async function UsersPage() {
  const admin = await requireAdmin();
  const rows = await db()
    .select({ id: users.id, name: users.name, email: users.email, role: users.role, active: users.active })
    .from(users)
    .orderBy(asc(users.name));

  return (
    <>
      <PageHeader title="Users" />
      <div className="grid items-start gap-6 lg:grid-cols-[1fr_20rem]">
        <Section title="Team" icon={Users} tone="blue">
          <ul className="divide-y divide-line">
            {rows.map((user) => (
              <li key={user.id} className="px-4 py-3">
                <div className="flex flex-wrap items-center gap-3">
                  <Avatar name={user.name} />
                  <div className="min-w-0">
                    <p className="font-medium">
                      {user.name}
                      {!user.active && <span className="ml-2 text-xs text-red-700">Blocked</span>}
                    </p>
                    <p className="text-sm break-all text-muted">{user.email}</p>
                  </div>
                  <span className="ml-auto"><RoleBadge role={user.role} /></span>
                  {user.id !== admin.id && (
                    <form action={setUserActive}>
                      <input type="hidden" name="id" value={user.id} />
                      <input type="hidden" name="active" value={String(!user.active)} />
                      <button className="btn btn-sm">{user.active ? "Block" : "Unblock"}</button>
                    </form>
                  )}
                </div>
                {user.id !== admin.id && (
                  <details className="mt-2 text-sm">
                    <summary className="text-muted">Change role</summary>
                    <form action={setUserRole} className="mt-2 flex flex-wrap items-center gap-2">
                      <input type="hidden" name="id" value={user.id} />
                      <select key={user.role} className="input w-auto" name="role" defaultValue={user.role} aria-label={`Role of ${user.name}`}>{roleOptions}</select>
                      <button className="btn">Save role</button>
                    </form>
                  </details>
                )}
                <details className="mt-2 text-sm">
                  <summary className="cursor-pointer text-muted">Change password</summary>
                  <ActionForm action={resetPassword.bind(null, user.id)} submit="Save" className="mt-2 flex flex-wrap items-center gap-2">
                    <PasswordInput autoComplete="new-password" minLength={8} placeholder="New password" aria-label={`New password for ${user.name}`} />
                  </ActionForm>
                </details>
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
