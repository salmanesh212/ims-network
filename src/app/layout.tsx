import type { Metadata, Viewport } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import "./globals.css";
import { ThemeProvider } from "next-themes";
import { PwaRegistration } from "@/components/layout/pwa-registration";
import { Toaster } from "@/components/ui/sonner";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "IMS Network · ESITH Alumni",
  description: "The professional network for ESITH IMS alumni.",
  manifest: "/ims.webmanifest",
  appleWebApp: {capable:true,title:"IMS Network",statusBarStyle:"default"},
  // 180×180 opaque PNG is the size iOS uses for the home-screen icon.
  icons: {apple:"/apple-touch-icon.png",icon:"/ims-icon-192.png"},
  formatDetection: {telephone:false, email:false, address:false},
};

// iPhone: draw edge to edge (layout uses env(safe-area-inset-*)) and tint the
// Safari / status bar with the page background in each colour scheme.
export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#f7f8fa" },
    { media: "(prefers-color-scheme: dark)", color: "#111315" },
  ],
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html
      lang="en"
      suppressHydrationWarning
      className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}
    >
      <body className="min-h-full flex flex-col"><ThemeProvider attribute="class" defaultTheme="dark" enableSystem disableTransitionOnChange>{children}
        <PwaRegistration/><Toaster />
        </ThemeProvider>
      </body>
    </html>
  );
}
