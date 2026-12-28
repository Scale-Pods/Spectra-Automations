'use client';

import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { AuthForms } from "./auth-forms";
import Image from "next/image";

interface AuthModalProps {
    isOpen: boolean;
    onClose: () => void;
    defaultMode?: 'login' | 'forgot';
}

export function AuthModal({ isOpen, onClose, defaultMode = 'login' }: AuthModalProps) {
    return (
        <Dialog open={isOpen} onOpenChange={(open) => !open && onClose()}>
            <DialogContent className="max-w-md p-0 overflow-hidden bg-white border-slate-200 shadow-2xl rounded-3xl text-slate-900">
                <DialogHeader className="sr-only">
                    <DialogTitle>Authentication</DialogTitle>
                    <DialogDescription>
                        Authenticate to access your dashboard and manage your business automation.
                    </DialogDescription>
                </DialogHeader>
                <div className="relative p-8 pt-12">
                    {/* Background effects */}
                    <div className="absolute top-0 left-1/2 -translate-x-1/2 w-64 h-32 bg-violet-500/10 blur-[80px] -z-10 rounded-full"></div>

                    <div className="flex justify-center mb-8">
                        <div className="relative w-56 h-16 rounded-xl bg-slate-50 dark:!bg-white border border-slate-200 p-2 shadow-sm">
                            <Image
                                src="/spectra-wide-logo.png"
                                alt="Spectra Automation Logo"
                                fill
                                className="object-contain p-1"
                                priority
                            />
                        </div>
                    </div>

                    <AuthForms defaultMode={defaultMode} onSuccess={onClose} />
                </div>
            </DialogContent>
        </Dialog>
    );
}
