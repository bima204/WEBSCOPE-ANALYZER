import type { Metadata } from "next";
import { JetBrains_Mono, Space_Grotesk } from "next/font/google";
import "./globals.css";

const spaceGrotesk = Space_Grotesk({
  subsets: ["latin"],
  variable: "--font-sans",
  display: "swap",
});

const jetbrainsMono = JetBrains_Mono({
  subsets: ["latin"],
  variable: "--font-mono",
  display: "swap",
});

export const metadata: Metadata = {
  title: "WEBSCOPE ANALYZER // Tech Stack, Speed & Button Audit",
  description:
    "Screening otomatis WordPress vs Pure Coding, metrik loading time, audit tombol interaktif, dan screening jaringan brand.",
  icons: {
    icon: "/webscope-logo.jpeg",
    apple: "/webscope-logo.jpeg",
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="id" className={`dark ${spaceGrotesk.variable} ${jetbrainsMono.variable}`}>
      <body className="antialiased selection:bg-[#d8ff00] selection:text-black">
        {children}
      </body>
    </html>
  );
}
