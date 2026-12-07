import type { Metadata, Viewport } from "next";
import { Nunito_Sans } from "next/font/google";
import "./globals.css";

const nunito = Nunito_Sans({
  variable: "--font-nunito",
  subsets: ["latin"],
  display: "swap",
});

export const metadata: Metadata = {
  title: "AgroKallpa · El clima de tu chacra",
  description: "El clima de tu chacra, noche a noche. Alertas de helada y humedad para Áncash.",
};

export const viewport: Viewport = {
  themeColor: "#FBF8F1",
  width: "device-width",
  initialScale: 1,
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="es" className={`${nunito.variable} h-full antialiased`}>
      <body className={`${nunito.className} flex min-h-full flex-col bg-cream text-ink`}>{children}</body>
    </html>
  );
}
