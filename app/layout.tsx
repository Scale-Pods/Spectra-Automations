import type { Metadata } from "next";
import "./globals.css";
import "./dark.css";

export const metadata: Metadata = {
    title: "Spectra Automation | AI Automation",
    description: "AI-Powered Marketing & Operations managed by ScalePods",
    icons: {
        icon: '/spectra-logo.png',
        shortcut: '/spectra-logo.png',
        apple: '/spectra-logo.png',
    },
};

export default function RootLayout({
    children,
}: Readonly<{
    children: React.ReactNode;
}>) {
    return (
        <html lang="en" suppressHydrationWarning className="light">
            <head>
                {/* Apply the saved theme before anything is painted. */}
                <script dangerouslySetInnerHTML={{ __html: `try{if(localStorage.getItem("theme")==="dark"){var c=document.documentElement.classList;c.add("dark");c.remove("light")}}catch(e){}` }} />
            </head>
            <body className="font-sans antialiased">{children}</body>
        </html>
    );
}
