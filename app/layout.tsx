import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";
import "@fontsource-variable/outfit";
import "./globals.css";

export const metadata: Metadata = {
  title: "Clima por CEP",
  applicationName: "Clima por CEP",
  description: "Digite um CEP brasileiro e veja o clima atual da cidade.",
  icons: { icon: "/icone/192", apple: "/icone/192" },
};

export const viewport: Viewport = {
  viewportFit: "cover",
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#e9f1f7" },
    { media: "(prefers-color-scheme: dark)", color: "#0c1724" },
  ],
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="pt-BR">
      <body>{children}</body>
    </html>
  );
}
