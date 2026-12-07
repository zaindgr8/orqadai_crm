import type { Metadata } from "next";
import { IBM_Plex_Sans_Arabic, Plus_Jakarta_Sans } from "next/font/google";
import "./globals.css";

const jakarta = Plus_Jakarta_Sans({ variable: "--font-jakarta", subsets: ["latin"], weight: ["400", "500", "600", "700", "800"] });
const plexArabic = IBM_Plex_Sans_Arabic({ variable: "--font-plex-arabic", subsets: ["arabic"], weight: ["500", "700"] });

export const metadata: Metadata = {
  title: { default: "Orqad AI CRM · Where Business Meets Intelligence.", template: "%s · Orqad AI CRM" },
  description: "Orqad AI CRM, the AI-powered real estate CRM for the UAE. Your AI sales squad works your pipeline around the clock: every lead logged, every follow-up on time. You approve, and you close.",
  applicationName: "Orqad AI CRM",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`${jakarta.variable} ${plexArabic.variable} h-full antialiased`}>
      <body className="min-h-full font-sans">{children}</body>
    </html>
  );
}
