import type { Metadata, Viewport } from "next";
import ServiceWorkerRegister from "@/components/ServiceWorkerRegister";
import { CLUB } from "@/config/clubData";
import "./globals.css";

export const metadata: Metadata = {
  title: { default: `${CLUB.appName}`, template: `%s · ${CLUB.appName}` },
  description: `Launch log, live GPS beacon and shore cover dashboard for ${CLUB.name} rowers.`,
  appleWebApp: { capable: true, statusBarStyle: "black", title: "BYC Rowing" },
  formatDetection: { telephone: false },
};

export const viewport: Viewport = {
  themeColor: "#000000",
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en-GB" className="h-full antialiased">
      <body className="min-h-full bg-black text-white">
        {children}
        <ServiceWorkerRegister />
      </body>
    </html>
  );
}
