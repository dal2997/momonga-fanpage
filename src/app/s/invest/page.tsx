import type { Metadata } from "next";
import InvestClient from "./InvestClient";
export const metadata: Metadata = { title: "개인 페이지", robots: { index: false, follow: false, noarchive: true } };
export default function PrivateInvestPage() { return <InvestClient />; }
