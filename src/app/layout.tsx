import type { Metadata } from "next";
import "./globals.css";
import { StellarProvider } from "@/components/StellarProvider";
import { ThemeProvider } from "@/components/theme-provider";

export const metadata: Metadata = {
  title: "LumenPrompt — Stellar AI Prompt Marketplace",
  description:
    "Explore, create, and trade AI prompts on Stellar Soroban with instant XLM settlement.",
  icons: "/images/logo.png",
  openGraph: {
    title: "LumenPrompt — Stellar AI Prompt Marketplace",
    description:
      "Explore a curated collection of top creator AI prompts settled on Stellar Soroban.",
    url: "https://lumenprompt.example.com",
    siteName: "LumenPrompt",
    locale: "en_US",
    type: "website",
  },
  twitter: {
    card: "summary_large_image",
    site: "@lumenprompt",
    creator: "@lumenprompt",
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" suppressHydrationWarning>
      <body className="min-h-screen bg-gray-950 antialiased selection:bg-primary/20 selection:text-white">
        <StellarProvider>
          <ThemeProvider attribute="class" defaultTheme="dark" enableSystem={false}>
            {children}
          </ThemeProvider>
        </StellarProvider>
      </body>
    </html>
  );
}
