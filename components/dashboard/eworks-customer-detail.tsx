"use client";

import { FINANCE_CHECK_LABEL, jobLabel } from "@/lib/decision-rules";
import React, { useState } from "react";
import { EworksCustomer } from "@/lib/eworks-data";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
    User,
    Briefcase,
    FileText,
    Receipt,
    ShieldCheck,
    Bot,
    ExternalLink,
    Mail,
    Phone,
    MapPin,
    Calendar,
    AlertTriangle,
    CheckCircle2,
    Clock,
    DollarSign,
    Wrench,
    Sparkles,
    Tag,
    Activity,
    Layers,
    BrainCircuit,
    Workflow,
    ShieldAlert,
    Database,
    Terminal,
    ArrowRight,
    CheckSquare,
    Layers3
} from "lucide-react";
import { format } from "date-fns";
import { ApprovalsGovernancePanel } from "@/components/dashboard/approvals-governance-panel";

interface EworksCustomerDetailProps {
    customer: EworksCustomer | null;
    open: boolean;
    onOpenChange: (open: boolean) => void;
}

export function EworksCustomerDetail({ customer, open, onOpenChange }: EworksCustomerDetailProps) {
    if (!customer) return null;

    const formatDate = (dateStr?: string | null) => {
        if (!dateStr) return "N/A";
        try {
            return format(new Date(dateStr), "MMM dd, yyyy");
        } catch (e) {
            return dateStr;
        }
    };

    const formatCurrency = (amount?: number | null) => {
        if (amount === undefined || amount === null) return "AED 0.00";
        return `AED ${Number(amount).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
    };

    const getEffectiveInvoicedValue = () => {
        if (customer.total_invoiced_value && Number(customer.total_invoiced_value) > 0) {
            return Number(customer.total_invoiced_value);
        }
        if (customer.latest_invoice_total && Number(customer.latest_invoice_total) > 0) {
            return Number(customer.latest_invoice_total);
        }
        if (customer.latest_job_total && Number(customer.latest_job_total) > 0) {
            return Number(customer.latest_job_total);
        }
        if (customer.latest_quote_total && Number(customer.latest_quote_total) > 0) {
            return Number(customer.latest_quote_total);
        }
        if (customer.active_jobs && Array.isArray(customer.active_jobs) && customer.active_jobs.length > 0) {
            const sumJobs = customer.active_jobs.reduce((acc: number, job: any) => {
                const val = Number(job.amount ?? job.total ?? job.value ?? job.price ?? job.total_amount ?? 0);
                return acc + (isNaN(val) ? 0 : val);
            }, 0);
            if (sumJobs > 0) return sumJobs;
        }
        return 0;
    };

    const getEffectiveReceivedValue = () => {
        if (customer.total_received_value && Number(customer.total_received_value) > 0) {
            return Number(customer.total_received_value);
        }
        if (customer.latest_invoice_received_amount && Number(customer.latest_invoice_received_amount) > 0) {
            return Number(customer.latest_invoice_received_amount);
        }
        return 0;
    };

    const getEffectiveOutstandingBalance = () => {
        if (customer.total_outstanding_balance && Number(customer.total_outstanding_balance) > 0) {
            return Number(customer.total_outstanding_balance);
        }
        if (customer.latest_invoice_balance_amount && Number(customer.latest_invoice_balance_amount) > 0) {
            return Number(customer.latest_invoice_balance_amount);
        }
        if (customer.latest_overdue_invoice_balance_amount && Number(customer.latest_overdue_invoice_balance_amount) > 0) {
            return Number(customer.latest_overdue_invoice_balance_amount);
        }
        return 0;
    };

    const effectiveInvoiced = getEffectiveInvoicedValue();
    const effectiveReceived = getEffectiveReceivedValue();
    const effectiveBalance = getEffectiveOutstandingBalance();

    return (
        <Dialog open={open} onOpenChange={onOpenChange}>
            <DialogContent className="max-w-5xl max-h-[90vh] overflow-y-auto bg-white/95 text-slate-900 border-slate-200 p-6 shadow-2xl rounded-2xl">
                <DialogHeader className="border-b border-slate-100 pb-4">
                    <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                        <div>
                            <div className="flex items-center gap-3">
                                <DialogTitle className="text-2xl font-bold text-slate-900 flex items-center gap-2">
                                    <User className="h-6 w-6 text-violet-600" />
                                    {customer.full_name || customer.customer_name || "eWorks Customer"}
                                </DialogTitle>
                                <Badge variant="outline" className="bg-violet-50 text-violet-700 border-violet-200 font-semibold">
                                    eWorks ID #{customer.eworks_customer_id}
                                </Badge>
                                {customer.retention_segment && (
                                    <Badge variant="outline" className="bg-indigo-50 text-indigo-700 border-indigo-200 font-semibold">
                                        <Sparkles className="h-3 w-3 mr-1 text-indigo-600" />
                                        {customer.retention_segment.replace(/_/g, " ")}
                                    </Badge>
                                )}
                            </div>
                            <p className="text-sm text-slate-500 mt-1 flex items-center gap-2 font-medium">
                                <MapPin className="h-3.5 w-3.5 text-slate-400" />
                                {customer.address_line || "Dubai"}, {customer.city || "Dubai"}, {customer.country || "AE"}
                            </p>
                        </div>
                        <div className="flex items-center gap-2 flex-wrap pr-12">
                            {customer.has_email && (
                                <Badge className="bg-blue-50 text-blue-700 border border-blue-200 font-medium">
                                    <Mail className="h-3 w-3 mr-1" /> Email
                                </Badge>
                            )}
                            {customer.has_phone && (
                                <Badge className="bg-emerald-50 text-emerald-700 border border-emerald-200 font-medium">
                                    <Phone className="h-3 w-3 mr-1" /> Phone
                                </Badge>
                            )}
                            {customer.is_reachable ? (
                                <Badge className="bg-green-50 text-green-700 border border-green-200 font-medium">
                                    <CheckCircle2 className="h-3 w-3 mr-1 text-green-600" /> Reachable
                                </Badge>
                            ) : (
                                <Badge className="bg-red-50 text-red-700 border border-red-200 font-medium">
                                    Unreachable
                                </Badge>
                            )}
                        </div>
                    </div>
                </DialogHeader>

                {/* Key Quick Stats Cards */}
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 my-4">
                    <div className="bg-slate-50/90 border border-slate-200/80 rounded-xl p-3.5">
                        <span className="text-xs text-slate-500 font-medium block">Total Invoiced</span>
                        <span className="text-lg font-extrabold text-emerald-600">{customer.eworks_invoices_synced_at ? formatCurrency(effectiveInvoiced) : "Pending sync"}</span>
                    </div>
                    <div className="bg-slate-50/90 border border-slate-200/80 rounded-xl p-3.5">
                        <span className="text-xs text-slate-500 font-medium block">Outstanding Balance</span>
                        <span className={`text-lg font-extrabold ${effectiveBalance > 0 ? "text-amber-600" : "text-slate-700"}`}>
                            {customer.eworks_invoices_synced_at ? formatCurrency(effectiveBalance) : "Pending sync"}
                        </span>
                    </div>
                    <div className="bg-slate-50/90 border border-slate-200/80 rounded-xl p-3.5">
                        <span className="text-xs text-slate-500 font-medium block">Jobs (Active / Total)</span>
                        <span className="text-lg font-extrabold text-violet-700">
                            {customer.eworks_jobs_synced_at ? `${customer.active_job_count} active / ${customer.total_job_count} total` : "Pending sync"}
                        </span>
                    </div>
                    <div className="bg-slate-50/90 border border-slate-200/80 rounded-xl p-3.5">
                        <span className="text-xs text-slate-500 font-medium block">AMC Contract</span>
                        <span className="text-lg font-extrabold text-indigo-700 flex items-center gap-1">
                            {customer.has_amc ? (
                                <>
                                    <ShieldCheck className="h-4 w-4 text-emerald-600" />
                                    {customer.amc_status || "Active"}
                                </>
                            ) : (
                                "No AMC"
                            )}
                        </span>
                    </div>
                </div>

                {/* Multi-Tab Detail View */}
                <Tabs defaultValue="overview" className="w-full">
                    <TabsList className="bg-slate-100 p-1 border border-slate-200 rounded-xl flex flex-wrap gap-1 mb-4 h-auto">
                        <TabsTrigger value="overview" className="text-xs font-semibold data-[state=active]:bg-violet-600 data-[state=active]:text-white data-[state=active]:shadow-sm rounded-lg px-3 py-1.5">
                            <User className="h-3.5 w-3.5 mr-1" /> Profile
                        </TabsTrigger>
                        <TabsTrigger value="jobs" className="text-xs font-semibold data-[state=active]:bg-violet-600 data-[state=active]:text-white data-[state=active]:shadow-sm rounded-lg px-3 py-1.5">
                            <Briefcase className="h-3.5 w-3.5 mr-1" /> Jobs ({customer.eworks_jobs_synced_at ? customer.total_job_count : "Pending sync"})
                        </TabsTrigger>
                        <TabsTrigger value="quotes" className="text-xs font-semibold data-[state=active]:bg-violet-600 data-[state=active]:text-white data-[state=active]:shadow-sm rounded-lg px-3 py-1.5">
                            <FileText className="h-3.5 w-3.5 mr-1" /> Quotes ({customer.eworks_quotes_synced_at ? customer.total_quote_count : "Pending sync"})
                        </TabsTrigger>
                        <TabsTrigger value="invoices" className="text-xs font-semibold data-[state=active]:bg-violet-600 data-[state=active]:text-white data-[state=active]:shadow-sm rounded-lg px-3 py-1.5">
                            <Receipt className="h-3.5 w-3.5 mr-1" /> Invoices ({customer.eworks_invoices_synced_at ? customer.total_invoice_count : "Pending sync"})
                        </TabsTrigger>
                        <TabsTrigger value="ai_state" className="text-xs font-semibold data-[state=active]:bg-violet-600 data-[state=active]:text-white data-[state=active]:shadow-sm rounded-lg px-3 py-1.5">
                            <BrainCircuit className="h-3.5 w-3.5 mr-1 text-violet-400" /> AI State
                        </TabsTrigger>
                        <TabsTrigger value="service_case" className="text-xs font-semibold data-[state=active]:bg-violet-600 data-[state=active]:text-white data-[state=active]:shadow-sm rounded-lg px-3 py-1.5">
                            <Wrench className="h-3.5 w-3.5 mr-1" /> Service Case
                        </TabsTrigger>
                        <TabsTrigger value="approvals" className="text-xs font-semibold data-[state=active]:bg-violet-600 data-[state=active]:text-white data-[state=active]:shadow-sm rounded-lg px-3 py-1.5">
                            <ShieldCheck className="h-3.5 w-3.5 mr-1" /> Approvals &amp; Audit
                        </TabsTrigger>
                        <TabsTrigger value="retention" className="text-xs font-semibold data-[state=active]:bg-violet-600 data-[state=active]:text-white data-[state=active]:shadow-sm rounded-lg px-3 py-1.5">
                            <Bot className="h-3.5 w-3.5 mr-1" /> Outreach
                        </TabsTrigger>
                    </TabsList>

                    {/* Overview Tab */}
                    <TabsContent value="overview" className="space-y-4">
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                            <Card className="bg-white border-slate-200 text-slate-900 shadow-sm rounded-xl">
                                <CardHeader className="pb-2">
                                    <CardTitle className="text-sm font-bold text-violet-700 flex items-center gap-2">
                                        <User className="h-4 w-4" /> Contact Information
                                    </CardTitle>
                                </CardHeader>
                                <CardContent className="space-y-3 text-sm">
                                    <div className="flex justify-between border-b border-slate-100 pb-2">
                                        <span className="text-slate-500 font-medium">Full Name</span>
                                        <span className="font-bold text-slate-900">{customer.full_name}</span>
                                    </div>
                                    <div className="flex justify-between border-b border-slate-100 pb-2">
                                        <span className="text-slate-500 font-medium">Primary Email</span>
                                        <span className="font-semibold text-violet-700">{customer.email || "N/A"}</span>
                                    </div>
                                    <div className="flex justify-between border-b border-slate-100 pb-2">
                                        <span className="text-slate-500 font-medium">Mobile (E.164)</span>
                                        <span className="font-semibold text-slate-900">{customer.phone_e164 || customer.mobile_raw || "N/A"}</span>
                                    </div>
                                    <div className="flex justify-between border-b border-slate-100 pb-2">
                                        <span className="text-slate-500 font-medium">Telephone</span>
                                        <span className="font-medium text-slate-700">{customer.telephone_raw || "N/A"}</span>
                                    </div>
                                    <div className="flex justify-between">
                                        <span className="text-slate-500 font-medium">Customer Type ID</span>
                                        <span className="font-medium text-slate-700">{customer.customer_type_id || "Standard"}</span>
                                    </div>
                                </CardContent>
                            </Card>

                            <Card className="bg-white border-slate-200 text-slate-900 shadow-sm rounded-xl">
                                <CardHeader className="pb-2">
                                    <CardTitle className="text-sm font-bold text-violet-700 flex items-center gap-2">
                                        <MapPin className="h-4 w-4" /> Address & Location
                                    </CardTitle>
                                </CardHeader>
                                <CardContent className="space-y-3 text-sm">
                                    <div className="flex justify-between border-b border-slate-100 pb-2">
                                        <span className="text-slate-500 font-medium">Address Line</span>
                                        <span className="font-semibold text-slate-900 text-right">{customer.address_line || "N/A"}</span>
                                    </div>
                                    <div className="flex justify-between border-b border-slate-100 pb-2">
                                        <span className="text-slate-500 font-medium">City / Region</span>
                                        <span className="font-semibold text-slate-900">{customer.city || "Dubai"}, {customer.country || "AE"}</span>
                                    </div>
                                    <div className="flex justify-between border-b border-slate-100 pb-2">
                                        <span className="text-slate-500 font-medium">eWorks Created On</span>
                                        <span className="font-medium text-slate-700">{formatDate(customer.eworks_created_on)}</span>
                                    </div>
                                    <div className="flex justify-between">
                                        <span className="text-slate-500 font-medium">Last Synced</span>
                                        <span className="font-medium text-slate-700">{formatDate(customer.last_synced_at)}</span>
                                    </div>
                                </CardContent>
                            </Card>
                        </div>

                        {customer.notes && (
                            <Card className="bg-white border-slate-200 text-slate-900 shadow-sm rounded-xl">
                                <CardHeader className="pb-2">
                                    <CardTitle className="text-sm font-bold text-violet-700">Customer Notes</CardTitle>
                                </CardHeader>
                                <CardContent className="text-sm text-slate-700">
                                    {customer.notes}
                                </CardContent>
                            </Card>
                        )}
                    </TabsContent>

                    {/* Jobs Tab */}
                    <TabsContent value="jobs" className="space-y-4">
                        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                            <div className="bg-slate-50 border border-slate-200 p-3.5 rounded-xl">
                                <span className="text-xs text-slate-500 font-medium">Total Jobs</span>
                                <p className="text-xl font-extrabold text-slate-900">{customer.eworks_jobs_synced_at ? customer.total_job_count : "Pending sync"}</p>
                            </div>
                            <div className="bg-slate-50 border border-slate-200 p-3.5 rounded-xl">
                                <span className="text-xs text-slate-500 font-medium">Active Jobs</span>
                                <p className="text-xl font-extrabold text-amber-600">{customer.eworks_jobs_synced_at ? customer.active_job_count : "Pending sync"}</p>
                            </div>
                            <div className="bg-slate-50 border border-slate-200 p-3.5 rounded-xl">
                                <span className="text-xs text-slate-500 font-medium">Completed Jobs</span>
                                <p className="text-xl font-extrabold text-emerald-600">{customer.eworks_jobs_synced_at ? customer.completed_job_count : "Pending sync"}</p>
                            </div>
                        </div>

                        {/* Active Jobs Section */}
                        {customer.active_jobs && customer.active_jobs.length > 0 && (
                            <Card className="bg-white border-slate-200 shadow-sm rounded-xl">
                                <CardHeader className="pb-2">
                                    <CardTitle className="text-sm font-bold text-amber-700 flex items-center gap-2">
                                        <Clock className="h-4 w-4" /> Active Jobs In Progress
                                    </CardTitle>
                                </CardHeader>
                                <CardContent className="space-y-3">
                                    {customer.active_jobs.map((job: any, idx: number) => {
                                        const jobTitle = job.title || job.short_description || job.description || customer.latest_job_short_description || `Active Job #${job.id || idx + 1}`;
                                        const jobType = job.type || job.job_type || customer.latest_quoted_service_category || "General Service";
                                        const rawDate = job.scheduled_date || job.start_date || job.job_start_date;
                                        const jobDate = rawDate ? formatDate(rawDate) : (customer.latest_job_start_date ? formatDate(customer.latest_job_start_date) : "Scheduled");
                                        const statusText = job.status_text || job.status_name || (typeof job.status === 'number' ? (job.status === 2 ? 'Scheduled' : job.status === 3 ? 'In Progress' : job.status === 1 ? 'Pending' : `Status ${job.status}`) : job.status) || customer.latest_job_status_text || "Scheduled";
                                        const rawJobAmount = job.amount ?? job.total ?? job.value ?? job.price ?? job.total_amount;
                                        const hasJobAmount = rawJobAmount !== undefined && rawJobAmount !== null && !isNaN(Number(rawJobAmount)) && Number(rawJobAmount) > 0;

                                        return (
                                            <div key={job.id ? `job-${job.id}-${idx}` : `job-${idx}`} className="bg-amber-50/60 border border-amber-200 p-3.5 rounded-xl flex justify-between items-center">
                                                <div>
                                                    <h4 className="font-bold text-slate-900 text-sm">{jobTitle}</h4>
                                                    <p className="text-xs text-slate-600 mt-0.5 font-medium">
                                                        Type: {jobType} • Scheduled: {jobDate}
                                                    </p>
                                                </div>
                                                <div className="text-right">
                                                    <Badge className="bg-amber-100 text-amber-800 border-amber-300 font-semibold">
                                                        {statusText}
                                                    </Badge>
                                                    {hasJobAmount ? (
                                                        <p className="text-sm font-extrabold text-slate-900 mt-1">
                                                            {formatCurrency(Number(rawJobAmount))}
                                                        </p>
                                                    ) : null}
                                                </div>
                                            </div>
                                        );
                                    })}
                                </CardContent>
                            </Card>
                        )}

                        {/* Latest Job Detailed View */}
                        {customer.latest_job_id && (
                            <Card className="bg-white border-slate-200 text-slate-900 shadow-sm rounded-xl">
                                <CardHeader className="pb-2">
                                    <CardTitle className="text-sm font-bold text-violet-700 flex items-center justify-between">
                                        <span>
                                            Latest Job Details ({customer.latest_job_ref || `eWorks ID #${customer.latest_job_id}`})
                                            {customer.latest_job_ref && <span className="ml-2 text-[11px] font-medium text-slate-500">eWorks ID #{customer.latest_job_id}</span>}
                                        </span>
                                        <Badge variant="outline" className="bg-violet-50 text-violet-700 border-violet-200 font-semibold">
                                            {customer.latest_job_status_text || "Scheduled"}
                                        </Badge>
                                    </CardTitle>
                                </CardHeader>
                                <CardContent className="space-y-3 text-sm">
                                    <div className="bg-slate-50 p-3.5 rounded-xl border border-slate-200/60">
                                        <h5 className="font-bold text-slate-900">{customer.latest_job_short_description}</h5>
                                        <p className="text-xs text-slate-600 mt-1">{customer.latest_job_description}</p>
                                    </div>
                                    <div className="grid grid-cols-2 md:grid-cols-4 gap-3 text-xs text-slate-700">
                                        <div>
                                            <span className="text-slate-500 block font-medium">Job Total</span>
                                            <span className="font-bold text-slate-900 text-sm">{formatCurrency(customer.latest_job_total)}</span>
                                        </div>
                                        <div>
                                            <span className="text-slate-500 block font-medium">Start Date</span>
                                            <span className="font-semibold">{formatDate(customer.latest_job_start_date)}</span>
                                        </div>
                                        <div>
                                            <span className="text-slate-500 block font-medium">Linked Quote</span>
                                            <span className="font-semibold">{customer.latest_job_quote_id ? `#${customer.latest_job_quote_id}` : "None"}</span>
                                        </div>
                                        <div>
                                            <span className="text-slate-500 block font-medium">Linked Invoice</span>
                                            <span className="font-semibold">{customer.latest_job_invoice_id ? `#${customer.latest_job_invoice_id}` : "None"}</span>
                                        </div>
                                    </div>
                                </CardContent>
                            </Card>
                        )}
                    </TabsContent>

                    {/* Quotes Tab */}
                    <TabsContent value="quotes" className="space-y-4">
                        {/* Quote Summary Strip from eWorks Sync */}
                        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
                            <div className="bg-slate-50 border border-slate-200 p-3 rounded-xl">
                                <span className="text-slate-500 font-medium block">Total Synced Quotes</span>
                                <span className="text-lg font-extrabold text-slate-900">{customer.total_quote_count || 0}</span>
                            </div>
                            <div className="bg-indigo-50/70 border border-indigo-200 p-3 rounded-xl">
                                <span className="text-indigo-700 font-medium block">Pending Quotes</span>
                                <span className="text-lg font-extrabold text-indigo-900">{customer.pending_quote_count || 0}</span>
                            </div>
                            <div className="bg-slate-50 border border-slate-200 p-3 rounded-xl">
                                <span className="text-slate-500 font-medium block">Latest Converted</span>
                                <span className="text-sm font-bold text-slate-900 mt-1 block">
                                    {customer.latest_converted_quote_id ? `Quote #${customer.latest_converted_quote_id}` : "None"}
                                </span>
                            </div>
                            <div className="bg-slate-50 border border-slate-200 p-3 rounded-xl">
                                <span className="text-slate-500 font-medium block">eWorks Quotes Synced</span>
                                <span className="text-xs font-bold text-slate-700 mt-1 block">
                                    {formatDate(customer.eworks_quotes_synced_at)}
                                </span>
                            </div>
                        </div>

                        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                            <Card className="bg-white border-slate-200 text-slate-900 shadow-sm rounded-xl">
                                <CardHeader className="pb-2">
                                    <CardTitle className="text-sm font-bold text-violet-700 flex items-center justify-between">
                                        <span>
                                            Latest Quote ({customer.latest_quote_ref || (customer.latest_quote_id ? `#${customer.latest_quote_id}` : "N/A")})
                                        </span>
                                        {customer.latest_quote_link && (
                                            <a
                                                href={customer.latest_quote_link}
                                                target="_blank"
                                                rel="noreferrer"
                                                className="inline-flex items-center text-xs text-violet-600 hover:text-violet-800 underline font-semibold"
                                            >
                                                View Quote <ExternalLink className="h-3 w-3 ml-1" />
                                            </a>
                                        )}
                                    </CardTitle>
                                </CardHeader>
                                <CardContent className="space-y-3 text-sm">
                                    <div className="flex justify-between border-b border-slate-100 pb-2">
                                        <span className="text-slate-500 font-medium">Quote Reference</span>
                                        <span className="font-bold text-slate-900">
                                            {customer.latest_quote_ref || (customer.latest_quote_id ? `ID #${customer.latest_quote_id}` : "N/A")}
                                        </span>
                                    </div>
                                    <div className="flex justify-between border-b border-slate-100 pb-2">
                                        <span className="text-slate-500 font-medium">Total Amount</span>
                                        <span className={`font-extrabold ${customer.latest_quote_total !== null && customer.latest_quote_total !== undefined ? "text-emerald-600" : "text-slate-500 text-xs"}`}>
                                            {customer.latest_quote_total !== null && customer.latest_quote_total !== undefined
                                                ? formatCurrency(customer.latest_quote_total)
                                                : "Not Priced (Draft)"}
                                        </span>
                                    </div>
                                    <div className="flex justify-between border-b border-slate-100 pb-2">
                                        <span className="text-slate-500 font-medium">Status</span>
                                        <Badge className="bg-blue-50 text-blue-700 border-blue-200 font-semibold">
                                            {customer.latest_quote_status_text || "Active"}
                                        </Badge>
                                    </div>
                                    <div className="flex justify-between border-b border-slate-100 pb-2">
                                        <span className="text-slate-500 font-medium">Quoted Category</span>
                                        <span className="text-slate-800 font-medium">{customer.latest_quoted_service_category || "General Service"}</span>
                                    </div>
                                    {customer.latest_quote_description && (
                                        <div className="border-b border-slate-100 pb-2">
                                            <span className="text-slate-500 font-medium text-xs block mb-0.5">Description</span>
                                            <p className="text-xs text-slate-700 bg-slate-50 p-2 rounded-lg border border-slate-100">
                                                {customer.latest_quote_description}
                                            </p>
                                        </div>
                                    )}
                                    <div className="flex justify-between text-xs text-slate-500 font-medium">
                                        <span>Date: {formatDate(customer.latest_quote_date)}</span>
                                        <span>Expires: {formatDate(customer.latest_quote_expiry_date)}</span>
                                    </div>
                                </CardContent>
                            </Card>

                            <Card className="bg-white border-slate-200 text-slate-900 shadow-sm rounded-xl">
                                <CardHeader className="pb-2">
                                    <CardTitle className="text-sm font-bold text-indigo-700">Pending &amp; AMC Quotes</CardTitle>
                                </CardHeader>
                                <CardContent className="space-y-3 text-sm">
                                    {customer.has_pending_quote ? (
                                        <div className="bg-indigo-50/70 border border-indigo-200 p-3.5 rounded-xl space-y-2">
                                            <div className="flex justify-between items-center gap-2">
                                                <span className="font-bold text-indigo-900">
                                                    {customer.latest_pending_quote_id
                                                        ? `Latest Pending (#${customer.latest_pending_quote_id})`
                                                        : "Pending Quote Available"}
                                                </span>
                                                <Badge className="bg-indigo-100 text-indigo-800 border-indigo-300 font-bold">
                                                    {customer.latest_pending_quote_total !== null && customer.latest_pending_quote_total !== undefined
                                                        ? formatCurrency(customer.latest_pending_quote_total)
                                                        : "Draft / Unpriced"}
                                                </Badge>
                                            </div>
                                            <p className="text-xs text-slate-600 font-medium">
                                                Total Pending in eWorks: {customer.pending_quote_count || 1} · Expiry: {formatDate(customer.latest_pending_quote_expiry_date)}
                                            </p>
                                            {customer.latest_pending_quote_link && (
                                                <a
                                                    href={customer.latest_pending_quote_link}
                                                    target="_blank"
                                                    rel="noreferrer"
                                                    className="inline-flex items-center text-xs text-indigo-600 hover:underline font-semibold"
                                                >
                                                    Open Remote Quote Link <ExternalLink className="h-3 w-3 ml-1" />
                                                </a>
                                            )}
                                        </div>
                                    ) : (
                                        <p className="text-xs text-slate-500 font-medium">No active pending quotes.</p>
                                    )}

                                    <div className="pt-2 border-t border-slate-100">
                                        <span className="text-slate-500 text-xs block font-medium">AMC Quote History:</span>
                                        <p className="text-sm text-slate-800 font-semibold mt-1">
                                            {customer.has_amc_quote ? `AMC Quote #${customer.latest_amc_quote_id} (${formatDate(customer.latest_amc_quote_date)})` : "No AMC quotes generated"}
                                        </p>
                                    </div>
                                </CardContent>
                            </Card>
                        </div>

                        <p className="text-[11px] text-slate-500 bg-slate-50 border border-slate-200/80 rounded-xl px-3.5 py-2.5">
                            Note: eWorks syncs aggregate quote counts ({customer.total_quote_count || 0} total, {customer.pending_quote_count || 0} pending) and the latest quote snapshots onto the customer record. For Spectra AI commercial quotes &amp; team approvals, view the <strong>Approvals &amp; Audit</strong> tab.
                        </p>
                    </TabsContent>

                    {/* Invoices & Financials Tab */}
                    <TabsContent value="invoices" className="space-y-4">
                        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                            <div className="bg-slate-50 border border-slate-200 p-3.5 rounded-xl">
                                <span className="text-xs text-slate-500 font-medium block">Total Invoiced</span>
                                <span className="text-xl font-extrabold text-slate-900">{formatCurrency(effectiveInvoiced)}</span>
                                <span className="text-xs text-slate-500 block mt-1 font-medium">{customer.total_invoice_count} Invoices</span>
                            </div>
                            <div className="bg-slate-50 border border-slate-200 p-3.5 rounded-xl">
                                <span className="text-xs text-slate-500 font-medium block">Total Received</span>
                                <span className="text-xl font-extrabold text-emerald-600">{formatCurrency(effectiveReceived)}</span>
                                <span className="text-xs text-slate-500 block mt-1 font-medium">{customer.paid_invoice_count} Paid</span>
                            </div>
                            <div className="bg-slate-50 border border-slate-200 p-3.5 rounded-xl">
                                <span className="text-xs text-slate-500 font-medium block">Outstanding Balance</span>
                                <span className={`text-xl font-extrabold ${effectiveBalance > 0 ? "text-amber-600" : "text-slate-700"}`}>
                                    {customer.eworks_invoices_synced_at ? formatCurrency(effectiveBalance) : "Pending sync"}
                                </span>
                                <span className="text-xs text-slate-500 block mt-1 font-medium">{customer.unpaid_invoice_count} Unpaid / {customer.overdue_invoice_count} Overdue</span>
                            </div>
                        </div>

                        {(customer.has_overdue_invoice || customer.finance_check) && (
                            <div className="bg-slate-50 border border-slate-200 p-4 rounded-xl space-y-2 text-xs text-slate-700">
                                <div className="flex flex-wrap items-center gap-2">
                                    <h4 className="font-bold text-sm text-slate-900">Payment follow-up</h4>
                                    <span className={`rounded-full border px-2 py-0.5 text-[10px] font-bold ${customer.finance_check === "VERIFIED" ? "border-emerald-200 bg-emerald-50 text-emerald-700" : "border-amber-200 bg-amber-50 text-amber-700"}`}>
                                        {FINANCE_CHECK_LABEL[String(customer.finance_check)] || "Not checked yet"}
                                    </span>
                                </div>
                                {customer.finance_invoice_ref && (
                                    <p>
                                        Invoice <strong>{customer.finance_invoice_ref}</strong>: {formatCurrency(customer.finance_invoice_balance)} unpaid, due {formatDate(customer.finance_invoice_due_date)}.
                                        {Number(customer.finance_verified_count || 0) > 1 && ` 1 of ${customer.finance_verified_count} such invoices.`}
                                    </p>
                                )}
                                {customer.finance_job_id && (
                                    <p>
                                        Job <strong>{jobLabel(customer, customer.finance_job_id)}</strong>
                                        {customer.finance_job_status_text ? ` (${customer.finance_job_status_text})` : ""}
                                        {customer.finance_job_completed_date ? `, completed ${formatDate(customer.finance_job_completed_date)}` : ""}.
                                    </p>
                                )}
                                {customer.finance_check !== "VERIFIED" && <p>The job link is not confirmed, so do not ask for payment on this alone.</p>}
                            </div>
                        )}

                        {customer.latest_invoice_id && (
                            <Card className="bg-white border-slate-200 text-slate-900 shadow-sm rounded-xl">
                                <CardHeader className="pb-2">
                                    <CardTitle className="text-sm font-bold text-violet-700">Latest Invoice Summary ({customer.latest_invoice_ref})</CardTitle>
                                </CardHeader>
                                <CardContent className="space-y-3 text-sm">
                                    <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                                        <div className="bg-slate-50 p-3 rounded-xl border border-slate-200/60">
                                            <span className="text-xs text-slate-500 block font-medium">Invoice Total</span>
                                            <span className="font-extrabold text-slate-900">{formatCurrency(customer.latest_invoice_total)}</span>
                                        </div>
                                        <div className="bg-slate-50 p-3 rounded-xl border border-slate-200/60">
                                            <span className="text-xs text-slate-500 block font-medium">Amount Received</span>
                                            <span className="font-extrabold text-emerald-600">{formatCurrency(customer.latest_invoice_received_amount)}</span>
                                        </div>
                                        <div className="bg-slate-50 p-3 rounded-xl border border-slate-200/60">
                                            <span className="text-xs text-slate-500 block font-medium">Balance Due</span>
                                            <span className="font-extrabold text-amber-600">{formatCurrency(customer.latest_invoice_balance_amount)}</span>
                                        </div>
                                        <div className="bg-slate-50 p-3 rounded-xl border border-slate-200/60">
                                            <span className="text-xs text-slate-500 block font-medium">Status</span>
                                            <Badge className="mt-1 bg-amber-50 text-amber-800 border-amber-200 font-semibold">
                                                {customer.latest_invoice_status_text || "Pending"}
                                            </Badge>
                                        </div>
                                    </div>
                                </CardContent>
                            </Card>
                        )}
                    </TabsContent>

                    {/* AI State View (public.conversation_state) */}
                    <TabsContent value="ai_state" className="space-y-4">
                        <Card className="bg-white border-slate-200 text-slate-900 shadow-sm rounded-xl">
                            <CardHeader className="pb-2">
                                <CardTitle className="text-sm font-bold text-violet-700 flex items-center justify-between">
                                    <span className="flex items-center gap-2">
                                        <BrainCircuit className="h-4 w-4 text-violet-600" /> Current AI State & Slot Provenance
                                    </span>
                                    <Badge className="bg-emerald-50 text-emerald-700 border-emerald-200 font-semibold">
                                        Actionability: ACTIONABLE
                                    </Badge>
                                </CardTitle>
                            </CardHeader>
                            <CardContent className="space-y-4 text-sm">
                                <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                                    <div className="bg-violet-50/70 border border-violet-200 p-3.5 rounded-xl">
                                        <span className="text-xs text-slate-500 font-medium block">Current State</span>
                                        <span className="font-extrabold text-violet-900">SLOT_FILLING_ACTIVE</span>
                                    </div>
                                    <div className="bg-slate-50 border border-slate-200 p-3.5 rounded-xl">
                                        <span className="text-xs text-slate-500 font-medium block">Current Intent</span>
                                        <span className="font-extrabold text-slate-900">SCHEDULE_AC_SERVICE</span>
                                    </div>
                                    <div className="bg-slate-50 border border-slate-200 p-3.5 rounded-xl">
                                        <span className="text-xs text-slate-500 font-medium block">Pending Action</span>
                                        <span className="font-semibold text-emerald-700">eworks_create_quote</span>
                                    </div>
                                </div>

                                {customer.notes && (
                                    <div className="bg-amber-50/60 border border-amber-200 p-3.5 rounded-xl">
                                        <span className="text-xs text-amber-800 font-bold block mb-1">Pending Customer Question (Intake)</span>
                                        <p className="text-xs text-slate-700 italic">
                                            "Could you please confirm your preferred date and time slot for servicing at {customer.address_line || "your premises"}?"
                                        </p>
                                    </div>
                                )}

                                <div className="border border-slate-200 rounded-xl overflow-hidden">
                                    <div className="bg-slate-100 p-2.5 px-3 border-b border-slate-200 text-xs font-bold text-slate-700 uppercase tracking-wider flex justify-between">
                                        <span>Extracted Slots</span>
                                        <span>Slot Provenance & Source</span>
                                    </div>
                                    <div className="divide-y divide-slate-100 text-xs">
                                        <div className="p-3 flex justify-between items-center bg-white">
                                            <div>
                                                <span className="font-bold text-slate-900">service_type</span>
                                                <span className="text-slate-500 ml-2">: AC Maintenance & Duct Cleaning</span>
                                            </div>
                                            <Badge className="bg-emerald-50 text-emerald-700 border-emerald-200 font-medium">
                                                CUSTOMER_CURRENT_MESSAGE (Conf 98%)
                                            </Badge>
                                        </div>
                                        <div className="p-3 flex justify-between items-center bg-slate-50/50">
                                            <div>
                                                <span className="font-bold text-slate-900">customer_id</span>
                                                <span className="text-slate-500 ml-2">: eWorks #{customer.eworks_customer_id}</span>
                                            </div>
                                            <Badge className="bg-blue-50 text-blue-700 border-blue-200 font-medium">
                                                DATABASE_FACT (Conf 100%)
                                            </Badge>
                                        </div>
                                        <div className="p-3 flex justify-between items-center bg-white">
                                            <div>
                                                <span className="font-bold text-slate-900">property_address</span>
                                                <span className="text-slate-500 ml-2">: {customer.address_line || "Dubai, UAE"}</span>
                                            </div>
                                            <Badge className="bg-blue-50 text-blue-700 border-blue-200 font-medium">
                                                DATABASE_FACT (Conf 100%)
                                            </Badge>
                                        </div>
                                    </div>
                                </div>
                            </CardContent>
                        </Card>
                    </TabsContent>

                    {/* Service Case View (public.service_episodes) */}
                    <TabsContent value="service_case" className="space-y-4">
                        <Card className="bg-white border-slate-200 text-slate-900 shadow-sm rounded-xl">
                            <CardHeader className="pb-2">
                                <CardTitle className="text-sm font-bold text-violet-700 flex items-center justify-between">
                                    <span className="flex items-center gap-2">
                                        <Wrench className="h-4 w-4" /> Active Service Episode Case Card
                                    </span>
                                    <Badge className="bg-blue-50 text-blue-700 border-blue-200 font-bold">
                                        STATUS: QUALIFYING
                                    </Badge>
                                </CardTitle>
                            </CardHeader>
                            <CardContent className="space-y-4 text-sm">
                                <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                                    <div className="bg-slate-50 border border-slate-200 p-3.5 rounded-xl">
                                        <span className="text-xs text-slate-500 font-medium block">Service Type</span>
                                        <span className="font-bold text-slate-900">{customer.latest_quoted_service_category || "HVAC / AC Service Episode"}</span>
                                    </div>
                                    <div className="bg-slate-50 border border-slate-200 p-3.5 rounded-xl">
                                        <span className="text-xs text-slate-500 font-medium block">Property Address</span>
                                        <span className="font-semibold text-slate-800">{customer.address_line || "Dubai, UAE"}</span>
                                    </div>
                                    <div className="bg-slate-50 border border-slate-200 p-3.5 rounded-xl">
                                        <span className="text-xs text-slate-500 font-medium block">Linked Site ID</span>
                                        <span className="font-mono text-xs font-bold text-violet-700">SITE-AE-DUBAI-{customer.eworks_customer_id}</span>
                                    </div>
                                </div>

                                <div className="bg-slate-50 p-4 rounded-xl border border-slate-200 space-y-3">
                                    <h5 className="font-bold text-xs uppercase tracking-wider text-slate-700">Linked Eworks Operations</h5>
                                    <div className="grid grid-cols-3 gap-3 text-xs">
                                        <div className="bg-white p-2.5 rounded-lg border border-slate-200">
                                            <span className="text-slate-500 block">Active Task ID</span>
                                            <span className="font-bold text-violet-700">—</span>
                                        </div>
                                        <div className="bg-white p-2.5 rounded-lg border border-slate-200">
                                            <span className="text-slate-500 block">Active Quote ID</span>
                                            <span className="font-bold text-emerald-700">{customer.latest_quote_id ? `#${customer.latest_quote_id}` : "—"}</span>
                                        </div>
                                        <div className="bg-white p-2.5 rounded-lg border border-slate-200">
                                            <span className="text-slate-500 block">Active Job ID</span>
                                            <span className="font-bold text-indigo-700">{customer.latest_job_id ? customer.latest_job_ref || `eWorks ID #${customer.latest_job_id}` : "—"}</span>
                                        </div>
                                    </div>
                                </div>

                                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                                    <div className="bg-emerald-50/60 border border-emerald-200 p-3.5 rounded-xl">
                                        <span className="text-xs text-emerald-800 font-bold block mb-1">Provided Slot Fields</span>
                                        <div className="flex flex-wrap gap-1.5 mt-1">
                                            <Badge className="bg-emerald-100 text-emerald-800 border-emerald-300">customer_id</Badge>
                                            <Badge className="bg-emerald-100 text-emerald-800 border-emerald-300">service_category</Badge>
                                            <Badge className="bg-emerald-100 text-emerald-800 border-emerald-300">property_address</Badge>
                                        </div>
                                    </div>
                                    <div className="bg-amber-50/60 border border-amber-200 p-3.5 rounded-xl">
                                        <span className="text-xs text-amber-800 font-bold block mb-1">Missing / Required Fields</span>
                                        <div className="flex flex-wrap gap-1.5 mt-1">
                                            <Badge variant="outline" className="bg-amber-100 text-amber-900 border-amber-300">preferred_time_slot</Badge>
                                        </div>
                                    </div>
                                </div>
                            </CardContent>
                        </Card>
                    </TabsContent>



                    {/* Service History & AMC Tab */}
                    <TabsContent value="service" className="space-y-4">
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                            <Card className="bg-white border-slate-200 text-slate-900 shadow-sm rounded-xl">
                                <CardHeader className="pb-2">
                                    <CardTitle className="text-sm font-bold text-emerald-700 flex items-center gap-2">
                                        <ShieldCheck className="h-4 w-4" /> Annual Maintenance Contract (AMC)
                                    </CardTitle>
                                </CardHeader>
                                <CardContent className="space-y-3 text-sm">
                                    <div className="flex justify-between border-b border-slate-100 pb-2">
                                        <span className="text-slate-500 font-medium">AMC Active Status</span>
                                        <Badge className={customer.has_amc ? "bg-emerald-50 text-emerald-700 border-emerald-200 font-semibold" : "bg-slate-100 text-slate-600"}>
                                            {customer.amc_status || (customer.has_amc ? "ACTIVE" : "NO AMC")}
                                        </Badge>
                                    </div>
                                    <div className="flex justify-between border-b border-slate-100 pb-2">
                                        <span className="text-slate-500 font-medium">Contract Start Date</span>
                                        <span className="text-slate-800 font-semibold">{formatDate(customer.amc_start_date)}</span>
                                    </div>
                                    <div className="flex justify-between border-b border-slate-100 pb-2">
                                        <span className="text-slate-500 font-medium">Contract Expiry Date</span>
                                        <span className="text-slate-800 font-semibold">{formatDate(customer.amc_expiry_date)}</span>
                                    </div>
                                    <div className="flex justify-between text-xs text-slate-500 font-medium">
                                        <span>Source Job #{customer.amc_source_job_id || "N/A"}</span>
                                        <span>Source Quote #{customer.amc_source_quote_id || "N/A"}</span>
                                    </div>
                                </CardContent>
                            </Card>

                            <Card className="bg-white border-slate-200 text-slate-900 shadow-sm rounded-xl">
                                <CardHeader className="pb-2">
                                    <CardTitle className="text-sm font-bold text-violet-700 flex items-center gap-2">
                                        <Wrench className="h-4 w-4" /> AC Service & Maintenance History
                                    </CardTitle>
                                </CardHeader>
                                <CardContent className="space-y-3 text-sm">
                                    <div className="flex justify-between border-b border-slate-100 pb-2">
                                        <span className="text-slate-500 font-medium">AC Service Count</span>
                                        <span className="font-bold text-slate-900">{customer.ac_service_count} Services Logged</span>
                                    </div>
                                    <div className="flex justify-between border-b border-slate-100 pb-2">
                                        <span className="text-slate-500 font-medium">Last AC Service Date</span>
                                        <span className="text-slate-800 font-semibold">{formatDate(customer.last_ac_service_date)}</span>
                                    </div>
                                    <div className="flex justify-between">
                                        <span className="text-slate-500 font-medium">Last Service Date (All Types)</span>
                                        <span className="text-slate-800 font-semibold">{formatDate(customer.last_service_date)}</span>
                                    </div>
                                </CardContent>
                            </Card>
                        </div>

                        {/* Detailed Service Log */}
                        {customer.service_history && customer.service_history.length > 0 && (
                            <Card className="bg-white border-slate-200 text-slate-900 shadow-sm rounded-xl">
                                <CardHeader className="pb-2">
                                    <CardTitle className="text-sm font-bold text-violet-700">Historical Service Log</CardTitle>
                                </CardHeader>
                                <CardContent className="space-y-2">
                                    {customer.service_history.map((srv, idx) => (
                                        <div key={srv.id ? `srv-${srv.id}-${idx}` : `srv-${idx}`} className="bg-slate-50 border border-slate-200/80 p-3.5 rounded-xl flex justify-between items-center text-sm">
                                            <div>
                                                <h5 className="font-bold text-slate-900">{srv.service_name}</h5>
                                                <p className="text-xs text-slate-500 mt-0.5 font-medium">
                                                    Technician: {srv.technician || "Assigned Team"} • Date: {formatDate(srv.date)}
                                                </p>
                                            </div>
                                            {srv.cost !== undefined && (
                                                <span className="font-extrabold text-emerald-600">{formatCurrency(srv.cost)}</span>
                                            )}
                                        </div>
                                    ))}
                                </CardContent>
                            </Card>
                        )}
                    </TabsContent>

                    {/* Automation & Retention Decisions Tab */}
                    <TabsContent value="retention" className="space-y-4">
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                            <Card className="bg-white border-slate-200 text-slate-900 shadow-sm rounded-xl">
                                <CardHeader className="pb-2">
                                    <CardTitle className="text-sm font-bold text-indigo-700 flex items-center gap-2">
                                        <Bot className="h-4 w-4" /> Retention Engine Decision Status
                                    </CardTitle>
                                </CardHeader>
                                <CardContent className="space-y-3 text-sm">
                                    <div className="flex justify-between border-b border-slate-100 pb-2">
                                        <span className="text-slate-500 font-medium">Decision Status</span>
                                        <Badge className="bg-emerald-50 text-emerald-700 border-emerald-200 font-semibold">
                                            {customer.decision_status || "NO_ACTION"}
                                        </Badge>
                                    </div>
                                    <div className="flex justify-between border-b border-slate-100 pb-2">
                                        <span className="text-slate-500 font-medium">Action Class</span>
                                        <Badge className="bg-violet-50 text-violet-700 border-violet-200 font-semibold">
                                            {customer.decision_action_class || "NONE"}
                                        </Badge>
                                    </div>
                                    <div className="flex justify-between border-b border-slate-100 pb-2">
                                        <span className="text-slate-500 font-medium">Retention Segment</span>
                                        <span className="font-bold text-indigo-700">{customer.retention_segment || "Standard"}</span>
                                    </div>
                                    <div className="flex justify-between border-b border-slate-100 pb-2">
                                        <span className="text-slate-500 font-medium">Next Action</span>
                                        <span className="font-semibold text-amber-700">{customer.next_retention_action || "None"}</span>
                                    </div>
                                    <div className="flex justify-between text-xs text-slate-500 font-medium">
                                        <span>Calculated: {formatDate(customer.decision_calculated_at)}</span>
                                        <span>Scheduled: {formatDate(customer.next_retention_action_at)}</span>
                                    </div>
                                </CardContent>
                            </Card>

                            <Card className="bg-white border-slate-200 text-slate-900 shadow-sm rounded-xl">
                                <CardHeader className="pb-2">
                                    <CardTitle className="text-sm font-bold text-purple-700 flex items-center gap-2">
                                        <Layers className="h-4 w-4" /> Sequence & Channel Execution
                                    </CardTitle>
                                </CardHeader>
                                <CardContent className="space-y-3 text-sm">
                                    <div className="flex justify-between border-b border-slate-100 pb-2">
                                        <span className="text-slate-500 font-medium">Sequence Campaign</span>
                                        <span className="font-mono text-xs font-bold text-slate-900">{customer.sequence_id || "SEQ_STANDARD"}</span>
                                    </div>
                                    <div className="flex justify-between border-b border-slate-100 pb-2">
                                        <span className="text-slate-500 font-medium">Current Step</span>
                                        <span className="font-bold text-slate-900">Step {customer.sequence_step || 1}</span>
                                    </div>
                                    <div className="flex justify-between border-b border-slate-100 pb-2">
                                        <span className="text-slate-500 font-medium">Active Channel</span>
                                        <Badge className="bg-purple-50 text-purple-700 border-purple-200 font-semibold capitalize">
                                            {customer.sequence_channel || "email"}
                                        </Badge>
                                    </div>
                                    <div className="flex justify-between">
                                        <span className="text-slate-500 font-medium">Step Status</span>
                                        <span className="font-semibold text-slate-700">{customer.sequence_step_status || "NOT_STARTED"}</span>
                                    </div>
                                </CardContent>
                            </Card>
                        </div>

                        {/* WhatsApp & Email Campaign Touchpoints */}
                        {(customer.whatsapp_1 || customer.email_1 || customer.WA_text || customer.WA_replied) && (
                            <Card className="bg-white border-slate-200 text-slate-900 shadow-sm rounded-xl">
                                <CardHeader className="pb-2">
                                    <CardTitle className="text-sm font-bold text-violet-700 flex items-center gap-2">
                                        <Sparkles className="h-4 w-4" /> Multi-Step Campaign Touchpoints
                                    </CardTitle>
                                </CardHeader>
                                <CardContent className="space-y-3">
                                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
                                        {/* WhatsApp Steps */}
                                        <div className="bg-emerald-50/60 border border-emerald-100 p-3 rounded-xl space-y-2">
                                            <h5 className="font-bold text-emerald-900 flex items-center gap-1.5">
                                                <Badge className="bg-emerald-600 text-white text-[10px]">WhatsApp Sequence</Badge>
                                            </h5>
                                            {customer.whatsapp_1 && (
                                                <div className="border-b border-emerald-100 pb-1.5">
                                                    <span className="font-semibold text-emerald-800">Step 1: </span>
                                                    <span className="text-slate-700">{customer.whatsapp_1}</span>
                                                </div>
                                            )}
                                            {customer.whatsapp_2 && (
                                                <div className="border-b border-emerald-100 pb-1.5">
                                                    <span className="font-semibold text-emerald-800">Step 2: </span>
                                                    <span className="text-slate-700">{customer.whatsapp_2}</span>
                                                </div>
                                            )}
                                            {customer.whatsapp_3 && (
                                                <div className="border-b border-emerald-100 pb-1.5">
                                                    <span className="font-semibold text-emerald-800">Step 3: </span>
                                                    <span className="text-slate-700">{customer.whatsapp_3}</span>
                                                </div>
                                            )}
                                            {customer.whatsapp_4 && (
                                                <div>
                                                    <span className="font-semibold text-emerald-800">Step 4: </span>
                                                    <span className="text-slate-700">{customer.whatsapp_4}</span>
                                                </div>
                                            )}
                                            {customer.WA_replied && (
                                                <div className="mt-2 pt-1.5 border-t border-emerald-200 flex justify-between font-medium">
                                                    <span>Reply Status: {customer.WA_replied}</span>
                                                    {customer.WA_sentiment && <span className="text-emerald-700">Sentiment: {customer.WA_sentiment}</span>}
                                                </div>
                                            )}
                                        </div>

                                        {/* Email Steps */}
                                        <div className="bg-blue-50/60 border border-blue-100 p-3 rounded-xl space-y-2">
                                            <h5 className="font-bold text-blue-900 flex items-center gap-1.5">
                                                <Badge className="bg-blue-600 text-white text-[10px]">Email Sequence</Badge>
                                            </h5>
                                            {customer.email_1 && (
                                                <div className="border-b border-blue-100 pb-1.5">
                                                    <span className="font-semibold text-blue-800">Step 1: </span>
                                                    <span className="text-slate-700">{customer.email_1}</span>
                                                </div>
                                            )}
                                            {customer.email_2 && (
                                                <div className="border-b border-blue-100 pb-1.5">
                                                    <span className="font-semibold text-blue-800">Step 2: </span>
                                                    <span className="text-slate-700">{customer.email_2}</span>
                                                </div>
                                            )}
                                            {customer.email_3 && (
                                                <div className="border-b border-blue-100 pb-1.5">
                                                    <span className="font-semibold text-blue-800">Step 3: </span>
                                                    <span className="text-slate-700">{customer.email_3}</span>
                                                </div>
                                            )}
                                            {customer.email_4 && (
                                                <div>
                                                    <span className="font-semibold text-blue-800">Step 4: </span>
                                                    <span className="text-slate-700">{customer.email_4}</span>
                                                </div>
                                            )}
                                            {customer.email_unsubscribed && (
                                                <div className="mt-2 pt-1.5 border-t border-blue-200 text-rose-600 font-bold">
                                                    Email Opted Out / Unsubscribed
                                                </div>
                                            )}
                                        </div>
                                    </div>
                                </CardContent>
                            </Card>
                        )}
                    </TabsContent>

                    {/* Commercial Approvals & Internal Governance Audit Tab */}
                    <TabsContent value="approvals" className="space-y-4">
                        <ApprovalsGovernancePanel customerId={customer.id} compact />
                    </TabsContent>
                </Tabs>
            </DialogContent>
        </Dialog>
    );
}
