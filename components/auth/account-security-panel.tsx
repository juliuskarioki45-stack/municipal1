"use client";

import { useState } from "react";
import { KeyRound, Mail } from "lucide-react";
import { toast } from "sonner";
import { createClient } from "@/lib/supabase/client";

const inputClass = "mt-1.5 w-full rounded-lg border border-white/10 bg-[#101011] px-3 py-2.5 text-sm text-slate-100 outline-none focus:border-emerald-400/50";

export function AccountSecurityPanel({ email }: { email: string }) {
  const supabase = createClient();
  const [newEmail, setNewEmail] = useState("");
  const [emailSaving, setEmailSaving] = useState(false);
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [passwordSaving, setPasswordSaving] = useState(false);

  async function updateEmail(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const normalizedEmail = newEmail.trim();
    if (!normalizedEmail || normalizedEmail.toLowerCase() === email.toLowerCase()) {
      toast.error("Enter a different email address.");
      return;
    }

    setEmailSaving(true);
    const { error } = await supabase.auth.updateUser({ email: normalizedEmail });
    if (error) toast.error(error.message);
    else {
      toast.success("Email change requested. Check your inbox to confirm it.");
      setNewEmail("");
    }
    setEmailSaving(false);
  }

  async function updatePassword(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (newPassword.length < 8) {
      toast.error("Use a password with at least 8 characters.");
      return;
    }
    if (newPassword !== confirmPassword) {
      toast.error("The passwords do not match.");
      return;
    }

    setPasswordSaving(true);
    const { error } = await supabase.auth.updateUser({ password: newPassword });
    if (error) toast.error(error.message);
    else {
      toast.success("Password updated. Use the new password next time you sign in.");
      setNewPassword("");
      setConfirmPassword("");
    }
    setPasswordSaving(false);
  }

  return (
    <section className="mb-5 overflow-hidden rounded-2xl border border-white/[0.09] bg-[#171718]">
      <header className="border-b border-white/[0.07] px-5 py-4">
        <h2 className="text-sm font-semibold">Account security</h2>
        <p className="mt-1 text-xs text-slate-500">Update the email and password you use to sign in.</p>
      </header>
      <div className="grid gap-5 p-5 lg:grid-cols-2">
        <form onSubmit={updateEmail} className="space-y-3">
          <div className="flex items-center gap-2 text-sm font-medium"><Mail size={16} className="text-emerald-300"/>Email address</div>
          <p className="text-xs text-slate-500">Current email: {email || "Unavailable"}. Supabase may ask you to confirm the change by email.</p>
          <label className="block text-xs text-slate-400">New email
            <input type="email" required autoComplete="email" value={newEmail} onChange={(event) => setNewEmail(event.target.value)} className={inputClass}/>
          </label>
          <button disabled={emailSaving} className="rounded-lg bg-emerald-400 px-4 py-2.5 text-sm font-semibold text-[#07130e] hover:bg-emerald-300 disabled:opacity-60">
            {emailSaving ? "Sending request…" : "Update email"}
          </button>
        </form>

        <form onSubmit={updatePassword} className="space-y-3">
          <div className="flex items-center gap-2 text-sm font-medium"><KeyRound size={16} className="text-emerald-300"/>Password</div>
          <p className="text-xs text-slate-500">Choose a new password with at least 8 characters.</p>
          <label className="block text-xs text-slate-400">New password
            <input type="password" required minLength={8} autoComplete="new-password" value={newPassword} onChange={(event) => setNewPassword(event.target.value)} className={inputClass}/>
          </label>
          <label className="block text-xs text-slate-400">Confirm new password
            <input type="password" required minLength={8} autoComplete="new-password" value={confirmPassword} onChange={(event) => setConfirmPassword(event.target.value)} className={inputClass}/>
          </label>
          <button disabled={passwordSaving} className="rounded-lg bg-emerald-400 px-4 py-2.5 text-sm font-semibold text-[#07130e] hover:bg-emerald-300 disabled:opacity-60">
            {passwordSaving ? "Updating…" : "Update password"}
          </button>
        </form>
      </div>
    </section>
  );
}
