"use client";

import { useState } from "react";
import { Building2, FolderKanban, Landmark, Plus, Save, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { createClient } from "@/lib/supabase/client";

type Department = { id: string; name: string; code: string | null; description: string | null; active: boolean };
type Category = Department;
type Municipality = { id: string; municipality_name: string; municipality_code: string | null; country: string; currency: string; monitoring_frequency_months: number; default_financial_year: string | null; address: string | null; phone: string | null; email: string | null };
const inputClass = "mt-1.5 w-full rounded-lg border border-white/10 bg-[#101011] px-3 py-2.5 text-sm text-slate-100 outline-none focus:border-emerald-400/50";

export function SettingsWorkspace({ initialSettings, initialDepartments, initialCategories, permissions }: {
  initialSettings: Municipality | null;
  initialDepartments: Department[];
  initialCategories: Category[];
  permissions: string[];
}) {
  const supabase = createClient();
  const [settings, setSettings] = useState<Municipality | null>(initialSettings ?? {
    id: "", municipality_name: "Municipality", municipality_code: null, country: "Kenya",
    currency: "KES", monitoring_frequency_months: 1, default_financial_year: "", address: null, phone: null, email: null,
  });
  const [departments, setDepartments] = useState(initialDepartments);
  const [categories, setCategories] = useState(initialCategories);
  const [saving, setSaving] = useState(false);
  const canSettings = permissions.includes("manage_settings");
  const canDepartments = permissions.includes("manage_departments");
  const canCategories = permissions.includes("manage_categories");

  async function saveSettings(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!settings) return;
    setSaving(true);
    const payload = { municipality_name: settings.municipality_name.trim(), municipality_code: settings.municipality_code || null, country: settings.country.trim(), currency: settings.currency, monitoring_frequency_months: Number(settings.monitoring_frequency_months), default_financial_year: settings.default_financial_year || null, address: settings.address || null, phone: settings.phone || null, email: settings.email || null };
    const result = settings.id ? await supabase.from("municipality_settings").update(payload).eq("id", settings.id) : await supabase.from("municipality_settings").insert(payload).select("id").single();
    if (result.error) toast.error(result.error.message);
    else { if (!settings.id && result.data) setSettings({ ...settings, id: result.data.id }); toast.success("Municipality settings saved"); }
    setSaving(false);
  }

  async function saveRecord(kind: "departments" | "project_categories", record: Department) {
    const table = kind === "departments" ? "departments" : "project_categories";
    const payload = { name: record.name.trim(), code: record.code?.trim() || null, description: record.description?.trim() || null, active: record.active };
    const result = record.id ? await supabase.from(table).update(payload).eq("id", record.id) : await supabase.from(table).insert(payload).select("id").single();
    if (result.error) toast.error(result.error.message);
    else {
      const created = !record.id && result.data ? { ...record, id: result.data.id } : record;
      const setter = kind === "departments" ? setDepartments : setCategories;
      setter((current) => record.id ? current.map((item) => item.id === record.id ? record : item) : [created, ...current]);
      toast.success(`${kind === "departments" ? "Department" : "Category"} saved`);
    }
  }

  async function removeRecord(kind: "departments" | "project_categories", record: Department) {
    if (!window.confirm(`Deactivate ${record.name}?`)) return;
    const { error } = await supabase.from(kind).update({ active: false }).eq("id", record.id);
    if (error) toast.error(error.message);
    else {
      const setter = kind === "departments" ? setDepartments : setCategories;
      setter((current) => current.map((item) => item.id === record.id ? { ...item, active: false } : item));
      toast.success("Record deactivated");
    }
  }

  function recordSection(title: string, kind: "departments" | "project_categories", rows: Department[], canEdit: boolean, Icon: typeof Building2) {
    const setter = kind === "departments" ? setDepartments : setCategories;
    const create = () => setter((current) => [{ id: "", name: "", code: "", description: "", active: true }, ...current]);
    return <section className="overflow-hidden rounded-2xl border border-white/[0.09] bg-[#171718]"><header className="flex items-center justify-between border-b border-white/[0.07] px-5 py-4"><div className="flex items-center gap-3"><span className="rounded-lg bg-emerald-400/10 p-2 text-emerald-300"><Icon size={17}/></span><div><h2 className="text-sm font-semibold">{title}</h2><p className="mt-1 text-xs text-slate-500">{rows.filter((row) => row.active).length} active</p></div></div>{canEdit && <button type="button" onClick={create} className="inline-flex items-center gap-1 rounded-lg border border-white/10 px-3 py-2 text-xs font-medium hover:bg-white/[0.05]"><Plus size={14}/>Add</button>}</header><div className="divide-y divide-white/[0.06]">{rows.map((row, index) => <form key={row.id || `new-${index}`} onSubmit={(event) => { event.preventDefault(); void saveRecord(kind, row); }} className={`grid gap-3 p-4 md:grid-cols-[1.1fr_.6fr_1.4fr_auto] ${!row.active ? "opacity-50" : ""}`}><input required disabled={!canEdit || !row.active} aria-label={`${title} name`} placeholder="Name" value={row.name} onChange={(event) => setter((current) => current.map((item, i) => i === index ? { ...item, name: event.target.value } : item))} className={inputClass}/><input disabled={!canEdit || !row.active} aria-label={`${title} code`} placeholder="Code" value={row.code ?? ""} onChange={(event) => setter((current) => current.map((item, i) => i === index ? { ...item, code: event.target.value } : item))} className={inputClass}/><input disabled={!canEdit || !row.active} aria-label={`${title} description`} placeholder="Description" value={row.description ?? ""} onChange={(event) => setter((current) => current.map((item, i) => i === index ? { ...item, description: event.target.value } : item))} className={inputClass}/><div className="flex items-center justify-end gap-1">{canEdit && row.active && <><button aria-label="Save record" className="rounded-lg p-2 text-emerald-300 hover:bg-emerald-400/10"><Save size={16}/></button>{row.id && <button type="button" onClick={() => void removeRecord(kind, row)} aria-label="Deactivate record" className="rounded-lg p-2 text-slate-500 hover:bg-rose-400/10 hover:text-rose-300"><Trash2 size={16}/></button>}</>}</div></form>)}{rows.length === 0 && <p className="p-8 text-center text-sm text-slate-500">No {title.toLowerCase()} configured yet.</p>}</div></section>;
  }

  return <main className="min-h-[calc(100vh-61px)] bg-[#101011] px-4 py-7 text-slate-100 sm:px-7 lg:px-10"><div className="mx-auto max-w-7xl"><header className="mb-7"><p className="text-xs font-semibold uppercase tracking-[0.18em] text-emerald-400">Configuration</p><h1 className="mt-2 text-2xl font-semibold tracking-tight">Municipality settings</h1><p className="mt-1 text-sm text-slate-400">Manage municipal identity, departments, and the project category catalogue.</p></header><div className="grid items-start gap-5 xl:grid-cols-[.9fr_1.1fr]"><form onSubmit={saveSettings} className="rounded-2xl border border-white/[0.09] bg-[#171718] p-5"><div className="mb-5 flex items-center gap-3"><span className="rounded-lg bg-blue-400/10 p-2 text-blue-300"><Landmark size={18}/></span><div><h2 className="text-sm font-semibold">Municipality identity</h2><p className="mt-1 text-xs text-slate-500">Used across dashboards and reports.</p></div></div>{settings ? <div className="grid gap-3 sm:grid-cols-2"><label className="text-xs text-slate-400">Municipality name<input required disabled={!canSettings} value={settings.municipality_name} onChange={(event) => setSettings({ ...settings, municipality_name: event.target.value })} className={inputClass}/></label><label className="text-xs text-slate-400">Municipality code<input disabled={!canSettings} value={settings.municipality_code ?? ""} onChange={(event) => setSettings({ ...settings, municipality_code: event.target.value })} className={inputClass}/></label><label className="text-xs text-slate-400">Country<input disabled={!canSettings} value={settings.country} onChange={(event) => setSettings({ ...settings, country: event.target.value })} className={inputClass}/></label><label className="text-xs text-slate-400">Currency<select disabled={!canSettings} value={settings.currency} onChange={(event) => setSettings({ ...settings, currency: event.target.value })} className={inputClass}><option>KES</option><option>USD</option><option>UGX</option><option>TZS</option></select></label><label className="text-xs text-slate-400">Monitoring interval (months)<input type="number" min="1" max="12" disabled={!canSettings} value={settings.monitoring_frequency_months} onChange={(event) => setSettings({ ...settings, monitoring_frequency_months: Number(event.target.value) })} className={inputClass}/></label><label className="text-xs text-slate-400">Financial year<input placeholder="e.g. 2026/2027" disabled={!canSettings} value={settings.default_financial_year ?? ""} onChange={(event) => setSettings({ ...settings, default_financial_year: event.target.value })} className={inputClass}/></label><label className="text-xs text-slate-400 sm:col-span-2">Address<input disabled={!canSettings} value={settings.address ?? ""} onChange={(event) => setSettings({ ...settings, address: event.target.value })} className={inputClass}/></label><label className="text-xs text-slate-400">Phone<input disabled={!canSettings} value={settings.phone ?? ""} onChange={(event) => setSettings({ ...settings, phone: event.target.value })} className={inputClass}/></label><label className="text-xs text-slate-400">Email<input type="email" disabled={!canSettings} value={settings.email ?? ""} onChange={(event) => setSettings({ ...settings, email: event.target.value })} className={inputClass}/></label></div> : <p className="py-8 text-center text-sm text-slate-500">Unable to load municipality settings.</p>}{canSettings && <button disabled={saving} className="mt-5 inline-flex items-center gap-2 rounded-lg bg-emerald-400 px-4 py-2.5 text-sm font-semibold text-[#07130e] hover:bg-emerald-300"><Save size={16}/>{saving ? "Saving…" : "Save settings"}</button>}</form><div className="space-y-5">{recordSection("Departments", "departments", departments, canDepartments, Building2)}{recordSection("Project categories", "project_categories", categories, canCategories, FolderKanban)}</div></div></div></main>;
}
