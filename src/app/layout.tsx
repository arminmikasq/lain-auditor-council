import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Lain Auditor Council — MiMo Smart Contract Review",
  description: "Three MiMo agents debate your Solidity contract live. White-hat, black-hat, and VC. Then a foreman delivers the verdict.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
