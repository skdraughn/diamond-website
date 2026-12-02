import type { Metadata } from "next";
import { Geist_Mono, Outfit } from "next/font/google";
import "./globals.css";
import ConfigureAmplify from "@/components/ConfigureAmplify";
import { openGraphImage } from "@/utils/sharedMetadata";
import ThemeRegistry from "./theme/ThemeRegistry";
import Header from "./components/Header";
import SiteFrame from "./components/SiteFrame";
import { AppRouterCacheProvider } from "@mui/material-nextjs/v16-appRouter";
import SiteStructuredData from "./components/SiteStructuredData";
import FirebaseAnalytics from "./components/FirebaseAnalytics";
import { mlbKrillionEnabled } from "./mlb-krillion/enabled";

const outfit = Outfit({
  variable: "--font-outfit",
  subsets: ["latin"],
  weight: ["400", "600", "700", "800"],
  display: "swap",
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

const siteDescription = mlbKrillionEnabled
  ? "Play daily baseball trivia and MLB games, including MLB Krillion. Solve player clues and reverse grids, compare stats, and draft a 162-0 team."
  : "Play daily baseball trivia and MLB games. Solve player clues and reverse grids, compare stats, and build a 162-0 team in your browser.";

export const metadata: Metadata = {
  title: "Diamond Trivia | Daily Baseball Trivia & MLB Games",
  description: siteDescription,
  openGraph: {
    ...openGraphImage,
    title: "Diamond Trivia | Daily Baseball Trivia & MLB Games",
    description: siteDescription,
    url: "https://www.diamondtrivia.app",
    siteName: "Diamond Trivia",
    type: "website",
  },
  twitter: {
    card: "summary_large_image",
    title: "Diamond Trivia",
    description: siteDescription,
  },
  metadataBase: new URL("https://www.diamondtrivia.app"),
  alternates: { canonical: "/" },
};

export const viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: "#071220",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {

  return (
    <html lang="en" className={`${outfit.variable} ${outfit.className}`}>
      <head>
        <meta name="apple-itunes-app" content="app-id=6761062612" />
        <meta name="format-detection" content="telephone=no" />
        <SiteStructuredData />
      </head>
      <body
        className={`${geistMono.variable} antialiased`}
      >
        <FirebaseAnalytics />
        <ConfigureAmplify />
        <AppRouterCacheProvider>
          <ThemeRegistry>
            <Header />
            <SiteFrame>{children}</SiteFrame>
          </ThemeRegistry>
        </AppRouterCacheProvider>
      </body>
    </html>
  );
}
