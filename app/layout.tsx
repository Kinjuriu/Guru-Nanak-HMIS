import type { Metadata, Viewport } from "next";
import { IBM_Plex_Sans } from "next/font/google";
import { SerwistProvider } from "@serwist/turbopack/react";
import { NextIntlClientProvider } from "next-intl";
import { getLocale } from "next-intl/server";
import { Header } from "@/components/layout/Header";
import { getStaffProfile } from "@/lib/auth/session";
import "./globals.css";

const plex = IBM_Plex_Sans({
  variable: "--font-plex",
  subsets: ["latin"],
  weight: ["400", "500", "600"],
});

export const metadata: Metadata = {
  title: "GNRSH HMIS",
  description: "Hospital management system prototype for Guru Nanak Ramgarhia Sikh Hospital",
};

export const viewport: Viewport = {
  themeColor: "#1F3A5F",
};

export default async function RootLayout({ children }: LayoutProps<"/">) {
  const [locale, profile] = await Promise.all([getLocale(), getStaffProfile()]);
  return (
    <html lang={locale} className={plex.variable}>
      <body className="flex min-h-screen flex-col">
        <SerwistProvider
          swUrl="/serwist/sw.js"
          disable={process.env.NODE_ENV === "development"}
        >
          <NextIntlClientProvider>
            <Header profile={profile} />
            {children}
          </NextIntlClientProvider>
        </SerwistProvider>
      </body>
    </html>
  );
}
