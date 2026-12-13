import type { Metadata } from "next";
import "./globals.css";
import { AppShell } from "@/components/AppShell";
import { ThemeProvider } from "@/components/ThemeProvider";

export const metadata: Metadata = {
  title: "AI Brand OS — Discovery, Attribution & Commerce Readiness",
  description:
    "All-in-One AI Brand, Discovery & Commerce Operating System for independent Indian D2C brands.",
};

// Pre-paint script prevents light/dark flash on initial load
const THEME_INIT_SCRIPT = `
(function() {
  try {
    var key = "ai-brand-os-theme";
    var saved = localStorage.getItem(key);
    var pref = (saved === "light" || saved === "dark" || saved === "system") ? saved : "system";
    var theme = pref === "system"
      ? (window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light")
      : pref;
    document.documentElement.setAttribute("data-theme", theme);
    document.documentElement.style.colorScheme = theme;
  } catch (e) {}
})();
`;

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_INIT_SCRIPT }} />
      </head>
      <body className="font-sans">
        <ThemeProvider>
          <AppShell>{children}</AppShell>
        </ThemeProvider>
      </body>
    </html>
  );
}
