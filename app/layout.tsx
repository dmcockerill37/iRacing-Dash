import type { Metadata } from "next";
import "./globals.css";
import { Geist } from "next/font/google";
import { cn } from "@/lib/utils";
import DashboardToaster from "@/app/components/DashboardToaster";

const geist = Geist({subsets:['latin'],variable:'--font-sans'});

export const metadata: Metadata = {
  title: "Daniel Cockerill's iRacing Dashboard",
  description: "Daniel Cockerill's personal iRacing statistics dashboard",
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en" className={cn("dark font-sans", geist.variable)}>
      <body className="min-h-screen overflow-x-hidden antialiased">
        {children}
        <DashboardToaster />
      </body>
    </html>
  );
}
