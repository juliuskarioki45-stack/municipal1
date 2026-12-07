import { LoginForm } from "@/components/auth/login-form";
import Link from "next/link";
import { ShieldCheck } from "lucide-react";

export default function LoginPage() {
  return (
    <main className="relative flex min-h-screen items-center justify-center overflow-hidden bg-[#f3f6f8] p-4 sm:p-8">
      <div aria-hidden="true" className="absolute inset-x-0 top-0 h-2 bg-gradient-to-r from-[#14263d] via-[#187550] to-[#b7a45a]" />
      <div aria-hidden="true" className="pointer-events-none absolute -left-28 -top-32 h-80 w-80 rounded-full bg-emerald-100/70 blur-3xl" />
      <section className="relative w-full max-w-[440px] rounded-2xl border border-slate-200/80 bg-white p-7 shadow-[0_24px_80px_-36px_rgba(15,35,57,0.28)] sm:p-9">
        <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-[#14263d] text-emerald-300 shadow-sm">
          <ShieldCheck size={25} aria-hidden="true" />
        </div>
        <p className="mt-7 text-xs font-semibold uppercase tracking-[0.16em] text-emerald-800">Municipal administration</p>
        <h1 className="mt-2 text-2xl font-bold tracking-tight text-[#14263d]">Municipality PMIS</h1>
        <p className="mt-2 text-sm leading-6 text-slate-500">Sign in to manage projects, budgets, and service delivery.</p>
        <LoginForm />
        <p className="mt-4 text-center text-sm text-slate-500">Forgot your password? <Link href="/forgot-password" className="font-medium text-emerald-800 hover:underline">Reset it</Link></p>
        <p className="mt-7 border-t border-slate-100 pt-5 text-center text-xs leading-5 text-slate-400">
          Authorized personnel only · Access is monitored and recorded
        </p>
      </section>
    </main>
  );
}
