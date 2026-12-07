"use client";

import { useState } from "react";
import { UserPlus } from "lucide-react";
import { toast } from "sonner";

type RoleOption = { name: string; description: string | null };
type InvitedUser = { id: string; full_name: string; email: string };

const inputClass = "mt-2 w-full rounded-lg border border-white/10 bg-[#101011] px-3 py-2.5 text-sm text-slate-100 outline-none focus:border-emerald-400/50";

export function InviteUserForm({ roles, configured, onInvited }: {
  roles: RoleOption[];
  configured: boolean;
  onInvited: (user: InvitedUser) => void;
}) {
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [roleName, setRoleName] = useState(roles.find((role) => role.name !== "super_administrator")?.name ?? roles[0]?.name ?? "");
  const [sending, setSending] = useState(false);

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!roleName) {
      toast.error("No roles are available to assign.");
      return;
    }

    setSending(true);
    try {
      const response = await fetch("/api/admin/invite-user", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ fullName, email, roleName }),
      });
      const result = await response.json() as { error?: string; user?: InvitedUser };
      if (!response.ok || !result.user) {
        toast.error(result.error ?? "The invitation could not be sent.");
        return;
      }

      onInvited(result.user);
      toast.success(`Invitation sent to ${result.user.email}.`);
      setFullName("");
      setEmail("");
    } catch {
      toast.error("Could not reach the invitation service. Try again.");
    } finally {
      setSending(false);
    }
  }

  return (
    <section className="mb-6 overflow-hidden rounded-2xl border border-white/[0.09] bg-[#171718]">
      <header className="border-b border-white/[0.07] px-5 py-4">
        <h2 className="text-sm font-semibold">Invite a user</h2>
        <p className="mt-1 text-xs text-slate-500">They’ll receive an email link to set up their account. Choose their starting role.</p>
        {!configured && <p className="mt-2 text-xs text-amber-300">Set SUPABASE_SECRET_KEY in .env.local, then restart the app to enable invitations.</p>}
      </header>
      <form onSubmit={submit} className="grid gap-4 p-5 md:grid-cols-2 xl:grid-cols-4">
        <label className="text-xs font-medium text-slate-400">Full name
          <input required minLength={2} maxLength={120} value={fullName} onChange={(event) => setFullName(event.target.value)} className={inputClass}/>
        </label>
        <label className="text-xs font-medium text-slate-400">Email address
          <input type="email" required maxLength={254} autoComplete="email" value={email} onChange={(event) => setEmail(event.target.value)} className={inputClass}/>
        </label>
        <label className="text-xs font-medium text-slate-400">Starting role
          <select required value={roleName} onChange={(event) => setRoleName(event.target.value)} className={inputClass}>
            {roles.map((role) => <option key={role.name} value={role.name}>{role.name.replaceAll("_", " ")}</option>)}
          </select>
        </label>
        <div className="flex items-end">
          <button disabled={sending || !roles.length || !configured} type="submit" className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-emerald-400 px-4 py-2.5 text-sm font-semibold text-[#07130e] hover:bg-emerald-300 disabled:opacity-50">
            <UserPlus size={17}/>{sending ? "Sending invite…" : "Send invite"}
          </button>
        </div>
      </form>
    </section>
  );
}
