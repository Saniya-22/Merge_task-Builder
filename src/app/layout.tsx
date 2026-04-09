import { AuthKitProvider } from "@workos-inc/authkit-nextjs/components";
import { withAuth } from "@workos-inc/authkit-nextjs";
import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import { isWorkOSEnabled } from "@/lib/workosEnabled";
import "./globals.css";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "MergeTasks",
  description: "Distributor workflow, client portal, and headless webstore",
};

export default async function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const bodyClass = `${geistSans.variable} ${geistMono.variable} font-sans`;

  if (!isWorkOSEnabled()) {
    return (
      <html lang="en">
        <body className={bodyClass}>{children}</body>
      </html>
    );
  }

  const auth = await withAuth();
  const { accessToken: _accessToken, ...initialAuth } = auth;

  return (
    <html lang="en">
      <body className={bodyClass}>
        <AuthKitProvider initialAuth={initialAuth}>{children}</AuthKitProvider>
      </body>
    </html>
  );
}
