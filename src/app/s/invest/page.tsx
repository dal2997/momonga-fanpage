import type { Metadata, Viewport } from "next";
import InvestClient from "./InvestClient";
export const metadata: Metadata = {
  title: "나의 투자 복기",
  applicationName: "투자복기",
  manifest: "/s/invest/manifest.webmanifest",
  appleWebApp: { capable: true, title: "투자복기", statusBarStyle: "default" },
  icons: {
    icon: [{ url: "/s/invest/icons/icon-192.png", sizes: "192x192", type: "image/png" }],
    apple: [{ url: "/s/invest/icons/icon-192.png", sizes: "192x192", type: "image/png" }],
  },
  robots: { index: false, follow: false, noarchive: true },
};
export const viewport: Viewport = { themeColor: "#3182f6" };
export default function PrivateInvestPage() { return <InvestClient />; }
