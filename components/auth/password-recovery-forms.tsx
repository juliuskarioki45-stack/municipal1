"use client";

import { useState } from "react";
import Link from "next/link";
import { toast } from "sonner";
import { createClient } from "@/lib/supabase/client";

const inputClass = "mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3.5 py-3 text-sm outline-none transition placeholder:text-slate-400 focus:border-emerald-700 focus:ring-4 focus:ring-emerald-700/10";
const buttonClass = "inline-flex w-full items-center justify-center rounded-lg bg-[#14263d] px-4 py-3 text-sm font-semibold text-white shadow-sm transition hover:bg-[#203b5b] disabled:cursor-not-allowed disabled:opacity-60";

export function PasswordResetRequestForm() {
  const [email, setEmail] = useState("");
  const [sending, setSending] = useState(false);

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSending(true);
    try {
      const supabase = createClient();
      const redirectTo = `${window.location.origin}/auth/callback?next=/reset-password`;
      const { error } = await supabase.auth.resetPasswordForEmail(email.trim(), { redirectTo });
      if (error) toast.error(error.message);
      else toast.success("If an account uses that email, a password reset link is on its way.");
    } catch {
      toast.error("Could not reach the password reset service. Check your connection and try again.");
    }
    setSending(false);
  }

  return <>
    <form onSubmit={submit} className="mt-6 space-y-4">
      <label className="block text-sm font-medium" htmlFor="reset-email">Email
        <input id="reset-email" type="email" required autoComplete="email" value={email} onChange={(event) => setEmail(event.target.value)} className={inputClass}/>
      </label>
      <button type="submit" disabled={sending} className={buttonClass}>{sending ? "Sending link…" : "Send reset link"}</button>
    </form>
    <p className="mt-5 text-center text-sm"><Link href="/login" className="font-medium text-emerald-800 hover:underline">Back to sign in</Link></p>
  </>;
}

export function SetNewPasswordForm() {
  const [password, setPassword] = useState("");
  const [confirmation, setConfirmation] = useState("");
  const [saving, setSaving] = useState(false);
  const [updated, setUpdated] = useState(false);

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (password !== confirmation) {
      toast.error("The passwords do not match.");
      return;
    }

    setSaving(true);
    try {
      const supabase = createClient();
      const { error } = await supabase.auth.updateUser({ password });
      if (error) toast.error(error.message);
      else {
        setUpdated(true);
        setPassword("");
        setConfirmation("");
        toast.success("Password updated successfully.");
      }
    } catch {
      toast.error("Could not update the password. Reopen the reset link and try again.");
    }
    setSaving(false);
  }

  if (updated) {
    return <p className="mt-6 rounded-lg bg-emerald-50 p-4 text-sm text-emerald-800">Your password is updated. You can now <Link href="/login" className="font-semibold underline">sign in</Link> with it.</p>;
  }

  return <form onSubmit={submit} className="mt-6 space-y-4">
    <label className="block text-sm font-medium" htmlFor="new-password">New password
      <input id="new-password" type="password" required minLength={8} autoComplete="new-password" value={password} onChange={(event) => setPassword(event.target.value)} className={inputClass}/>
    </label>
    <label className="block text-sm font-medium" htmlFor="confirm-new-password">Confirm new password
      <input id="confirm-new-password" type="password" required minLength={8} autoComplete="new-password" value={confirmation} onChange={(event) => setConfirmation(event.target.value)} className={inputClass}/>
    </label>
    <button type="submit" disabled={saving} className={buttonClass}>{saving ? "Updating…" : "Set new password"}</button>
  </form>;
}
