import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";

import { TooltipProvider } from "@/components/ui/tooltip";
import { BR_PRODUCT_NAME } from "@/lib/branding";
import { DEFAULT_LOCALE } from "@/lib/locale";
import { ThemeSync } from "@/components/layout/theme-sync";
import { themeInitScript } from "@/lib/theme";

import "./globals.css";

const geist = Geist({
  display: "swap",
  subsets: ["latin"],
  variable: "--font-ui",
});
const geistMono = Geist_Mono({
  display: "swap",
  subsets: ["latin"],
  variable: "--font-code",
});

export const metadata: Metadata = {
  title: BR_PRODUCT_NAME,
  description:
    "Software de assinatura eletrônica para pequenas empresas. Envie e assine documentos com simplicidade.",
  icons: {
    icon: "/icon.svg",
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang={DEFAULT_LOCALE} suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeInitScript }} />
      </head>
      <body className={`${geist.variable} ${geistMono.variable} antialiased`}>
        <ThemeSync />
        <TooltipProvider>{children}</TooltipProvider>
      </body>
    </html>
  );
}
