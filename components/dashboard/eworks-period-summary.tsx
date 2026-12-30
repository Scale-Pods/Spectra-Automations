"use client";

interface Props {
    breakdown: {
        jobs: { byStatus: { label: string; count: number }[]; excVat: number; incVat: number };
        quotes: { byStatus: { label: string; count: number }[]; excVat: number; incVat: number };
        invoices: { count: number; overdueAmount: number };
    };
    sync: { jobs: number; quotes: number; invoices: number; total: number } | null;
    jobBasis: "completed" | "created";
    onJobBasis: (b: "completed" | "created") => void;
    money: (v?: number | null) => string;
}

/** What the date range holds, laid out like the eWorks Job and Quote Summary reports. */
export function PeriodSummary({ breakdown, sync, jobBasis, onJobBasis, money }: Props) {
    const { jobs, quotes, invoices } = breakdown;
    const count = (list: { count: number }[]) => list.reduce((a, s) => a + s.count, 0);
    const behind = sync && Math.min(sync.jobs, sync.quotes, sync.invoices) < sync.total;

    const block = (title: string, list: { label: string; count: number }[], excVat: number, incVat: number) => (
        <div className="space-y-2">
            <div className="text-sm font-bold text-slate-900">{title}: {count(list)}</div>
            <div className="text-xs text-slate-700"><strong>{money(excVat)}</strong> exc. VAT · {money(incVat)} inc. VAT</div>
            <div className="flex flex-wrap gap-1.5">
                {list.map((s) => (
                    <span key={s.label} className="rounded-full border border-slate-200 bg-slate-50 px-2 py-0.5 text-[11px] font-semibold text-slate-700">{s.label}: {s.count}</span>
                ))}
            </div>
        </div>
    );

    return (
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-base font-bold text-slate-900">Selected period</h2>
                <div className="flex flex-wrap items-center gap-2 text-xs">
                    {behind && (
                        <span className="rounded-full border border-amber-200 bg-amber-50 px-2.5 py-1 font-semibold text-amber-700">
                            Syncing full history: jobs {sync.jobs}, quotes {sync.quotes}, invoices {sync.invoices} of {sync.total.toLocaleString()} accounts
                        </span>
                    )}
                    <span className="text-slate-500">Jobs dated by</span>
                    {([["completed", "Completed On"], ["created", "Created On"]] as const).map(([key, label]) => (
                        <button
                            key={key}
                            type="button"
                            onClick={() => onJobBasis(key)}
                            className={`rounded-full border px-3 py-1 font-semibold ${jobBasis === key ? "border-violet-600 bg-violet-600 text-white" : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50"}`}
                        >
                            {label}
                        </button>
                    ))}
                </div>
            </div>
            <div className="grid gap-4 md:grid-cols-3">
                {block("Jobs", jobs.byStatus, jobs.excVat, jobs.incVat)}
                {block("Quotes (by quote date)", quotes.byStatus, quotes.excVat, quotes.incVat)}
                <div className="space-y-2">
                    <div className="text-sm font-bold text-slate-900">Invoices (by invoice date): {invoices.count}</div>
                    <div className="text-xs text-slate-700">Overdue: <strong>{money(invoices.overdueAmount)}</strong></div>
                    <div className="text-[11px] text-slate-500">Draft and credited or cancelled invoices are left out.</div>
                </div>
            </div>
            <p className="text-[11px] text-slate-500">Active means Unassigned, Appointed, In Progress or Action Required. eWorks Job Summary hides In Progress, Action Required and Accepted jobs, so its total can be lower.</p>
        </div>
    );
}
