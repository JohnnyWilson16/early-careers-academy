import type { Metadata } from "next";
import { Atkinson_Hyperlegible_Next, Newsreader } from "next/font/google";
import { cookies } from "next/headers";
import { THEME_COOKIE } from "@/lib/theme";
import { Toaster } from "@/components/ui/sonner";
import "./globals.css";

const ui = Atkinson_Hyperlegible_Next({ subsets: ["latin"], variable: "--font-ui", display: "swap", adjustFontFallback: false });
const voice = Newsreader({ subsets: ["latin"], variable: "--font-voice", display: "swap" });

export const metadata: Metadata = {
  title: { default: "Intern Training Portal", template: "%s | Intern Training Portal" },
  description: "Internal platform to train, mentor and evaluate interns.",
  robots: { index: false, follow: false },
};

export default async function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  const dark = (await cookies()).get(THEME_COOKIE)?.value === "dark";
  return (
    <html lang="en" className={`${ui.variable} ${voice.variable}${dark ? " dark" : ""}`}>
      <body className="min-h-screen">
        {children}
        <Toaster />
      </body>
    </html>
  );
}
