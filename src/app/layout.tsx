import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Taubenhaus · Hof & Pflege",
  description: "Schichtplanung, Aufgaben und Pflegefälle für das Taubenhaus.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="de">
      <body>{children}</body>
    </html>
  );
}
