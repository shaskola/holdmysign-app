import type { Metadata, Viewport } from "next";
import { Archivo_Black, Inter, Permanent_Marker } from "next/font/google";
import { Toaster } from "@/components/ui/sonner";
import "./globals.css";

const marker = Permanent_Marker({ variable: "--font-marker", weight: "400", subsets: ["latin"] });
const archivo = Archivo_Black({ variable: "--font-archivo", weight: "400", subsets: ["latin"] });
const inter = Inter({ variable: "--font-inter", subsets: ["latin"] });

export const metadata: Metadata = {
  title: "HoldMySign",
  description: "Personas reales sosteniendo tu cartel, donde quieras.",
  manifest: "/manifest.webmanifest",
  appleWebApp: { capable: true, title: "HoldMySign", statusBarStyle: "default" },
};

export const viewport: Viewport = { themeColor: "#d9b48a", width: "device-width", initialScale: 1, viewportFit: "cover" };

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="es" className={`${marker.variable} ${archivo.variable} ${inter.variable} h-full antialiased`}>
      <body className="min-h-full flex flex-col bg-kraft text-ink font-sans">
        {children}
        <Toaster position="top-center" />
      </body>
    </html>
  );
}
