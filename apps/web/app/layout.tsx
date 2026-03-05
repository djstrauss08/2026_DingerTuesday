import type { Metadata } from "next";
import { Inter } from "next/font/google";
import "./globals.css";
import { Providers } from "@/components/providers";
import { Header } from "@/components/header";
import { Footer } from "@/components/footer";
import { SampleDataBanner } from "@/components/sample-data-banner";
import { ComingSoon } from "@/components/coming-soon";

const inter = Inter({ subsets: ["latin"], variable: "--font-sans" });

const isComingSoon = process.env.NEXT_PUBLIC_COMING_SOON === "true";

export const metadata: Metadata = {
  title: "Dinger Tuesday | MLB HR Prop Handicapping",
  description: "Data-driven MLB home run prop handicapping tool",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body className={`${inter.variable} font-sans antialiased`}>
        <Providers>
          {isComingSoon ? (
            <ComingSoon />
          ) : (
            <div className="min-h-screen flex flex-col">
              <Header />
              <SampleDataBanner />
              <main className="flex-1">{children}</main>
              <Footer />
            </div>
          )}
        </Providers>
      </body>
    </html>
  );
}
