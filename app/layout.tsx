import type { Metadata, Viewport } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import { MotionProvider } from "@/components/motion/MotionProvider";
import { ExplainProvider } from "@/components/explain";
import "./globals.css";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

const siteUrl = process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000";

const title = "Ad Engine";
const description =
  "Describe your business and get a grounded draft campaign: ranked publishers, persona-tuned ad copy, and a fully explained campaign configuration.";

export const metadata: Metadata = {
  metadataBase: new URL(siteUrl),
  title: {
    default: `${title} — publisher and creative planning`,
    template: `%s · ${title}`,
  },
  description,
  applicationName: title,
  keywords: [
    "ad campaign planner",
    "publisher recommendations",
    "retail media",
    "creative variants",
    "budget allocation",
    "shopper personas",
  ],
  authors: [{ name: "Ad Engine" }],
  creator: "Ad Engine",
  publisher: "Ad Engine",
  category: "advertising",
  alternates: {
    canonical: "/",
  },
  openGraph: {
    type: "website",
    locale: "en_US",
    url: "/",
    siteName: title,
    title: `${title} — publisher and creative planning`,
    description,
  },
  twitter: {
    card: "summary_large_image",
    title: `${title} — publisher and creative planning`,
    description,
  },
  robots: {
    index: true,
    follow: true,
    googleBot: {
      index: true,
      follow: true,
      "max-image-preview": "large",
      "max-snippet": -1,
      "max-video-preview": -1,
    },
  },
  formatDetection: {
    telephone: false,
    email: false,
    address: false,
  },
};

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: dark)", color: "#08090b" },
    { media: "(prefers-color-scheme: light)", color: "#08090b" },
  ],
  colorScheme: "dark",
  width: "device-width",
  initialScale: 1,
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="en"
      className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}
    >
      <body className="min-h-full flex flex-col">
        <MotionProvider>
          <ExplainProvider>{children}</ExplainProvider>
        </MotionProvider>
      </body>
    </html>
  );
}
