import type { Metadata, Viewport } from "next";
import { Suspense } from "react";
import { Shell } from "@/components/shell";
import { WorkspaceProvider } from "@/components/workspace";
import "./globals.css";

export const metadata: Metadata = {
  title: { default: "TalentOS", template: "%s | TalentOS" },
  description: "One workspace for sourcing, screening, outreach, interviews and hiring funnels.",
};
export const viewport: Viewport = { themeColor: "#11291f" };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en-IN">
      <body>
        <WorkspaceProvider>
          <Shell><Suspense>{children}</Suspense></Shell>
        </WorkspaceProvider>
      </body>
    </html>
  );
}
