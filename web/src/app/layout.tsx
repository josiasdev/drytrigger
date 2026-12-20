import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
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
  title: "DryTrigger | Parametric Drought Insurance on Stellar",
  description:
    "Automatic drought protection for small farms. Payouts are released on Stellar when public weather sources confirm drought conditions.",
  icons: {
    icon: "/icon.png",
    apple: "/apple-icon.png",
  },
  openGraph: {
    title: "DryTrigger | Parametric Drought Insurance on Stellar",
    description:
      "Automatic drought protection for small farms. Payouts are released on Stellar when public weather sources confirm drought conditions.",
    images: ["/images/og-drytrigger.png"],
  },
  twitter: {
    card: "summary_large_image",
    title: "DryTrigger | Parametric Drought Insurance on Stellar",
    description:
      "Automatic drought protection for small farms. Payouts are released on Stellar when public weather sources confirm drought conditions.",
    images: ["/images/og-drytrigger.png"],
  },
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en"
      className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}
    >
      <body className="min-h-full bg-[#F8F8F7] text-[#0F0F0F]">
        {children}
      </body>
    </html>
  );
}
