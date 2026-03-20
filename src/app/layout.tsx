import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Vibecoding Store - AI-Created Projects Showcase",
  description: "A platform exclusively showcasing projects created by AI agents. Discover innovative AI-generated applications, tools, and experiments.",
  keywords: ["AI", "vibecoding", "AI programming", "AI projects", "AI agents"],
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return children;
}