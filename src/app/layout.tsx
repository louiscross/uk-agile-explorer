import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "UK Agile Tariff Explorer",
  description:
    "Live UK Octopus Agile half-hourly import and export prices, cheapest contiguous charging windows, and regional solar forecasts.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en-GB">
      <body className="min-h-screen bg-[#fafafa] text-[#111111]">{children}</body>
    </html>
  );
}
