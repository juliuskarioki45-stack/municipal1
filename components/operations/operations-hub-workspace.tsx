"use client";

import { useState } from "react";
import { RecordsWorkspace } from "@/components/operations/records-workspace";

type Domain="procurement"|"monitoring"|"closeout";
const domains:{id:Domain;label:string;detail:string}[]=[
 {id:"procurement",label:"Procurement",detail:"Suppliers, contractors, plans, tenders, and contracts"},
 {id:"monitoring",label:"Monitoring & evaluation",detail:"Visits, inspections, indicators, risks, and corrective actions"},
 {id:"closeout",label:"Completion & handover",detail:"Completion approvals, handovers, evaluation, and maintenance"},
];

export function OperationsHubWorkspace({permissions,userId}:{permissions:string[];userId:string}){
 const[domain,setDomain]=useState<Domain>("procurement");
 return <div><nav aria-label="Operations modules" className="sticky top-[61px] z-20 border-b border-white/[0.07] bg-[#121213] px-4 py-3 sm:px-7 lg:px-10"><div className="mx-auto flex max-w-7xl gap-2 overflow-x-auto">{domains.map((item)=><button key={item.id} onClick={()=>setDomain(item.id)} className={`shrink-0 rounded-lg px-4 py-2 text-xs font-medium transition ${domain===item.id?"bg-white/[0.09] text-white":"text-slate-500 hover:bg-white/[0.04] hover:text-slate-200"}`}>{item.label}</button>)}</div></nav><div className="mx-auto max-w-7xl px-4 pt-5 sm:px-7 lg:px-10"><p className="text-sm text-slate-500">{domains.find((item)=>item.id===domain)?.detail}</p></div><RecordsWorkspace key={domain} domain={domain} permissions={permissions} userId={userId}/></div>;
}
