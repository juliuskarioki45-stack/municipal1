import { SetNewPasswordForm } from "@/components/auth/password-recovery-forms";
import { ShieldCheck } from "lucide-react";

export default function ResetPasswordPage() {
  return (
    <main className="relative flex min-h-screen items-center justify-center overflow-hidden bg-[#f3f6f8] p-4 sm:p-8">
      <section className="relative w-full max-w-[440px] rounded-2xl border border-slate-200/80 bg-white p-7 shadow-[0_24px_80px_-36px_rgba(15,35,57,0.28)] sm:p-9">
        <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-[#14263d] text-emerald-300 shadow-sm"><ShieldCheck size={25} aria-hidden="true"/></div>
        <p className="mt-7 text-xs font-semibold uppercase tracking-[0.16em] text-emerald-800">Account recovery</p>
        <h1 className="mt-2 text-2xl font-bold tracking-tight text-[#14263d]">Choose a new password</h1>
        <p className="mt-2 text-sm leading-6 text-slate-500">Use at least 8 characters. This form works after opening the secure link from your email.</p>
        <SetNewPasswordForm />
      </section>
    </main>
  );
}
