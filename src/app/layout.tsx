import type { Metadata, Viewport } from "next";
import { Noto_Sans, Noto_Serif, JetBrains_Mono } from "next/font/google";
import { Analytics } from "@vercel/analytics/next";
import { CloudflareWebAnalytics } from "@/components/analytics/cloudflare-web-analytics";
import "./globals.css";

const notoSans = Noto_Sans({
  subsets: ["latin"],
  variable: "--font-sans",
  display: "swap",
});
const notoSerif = Noto_Serif({
  subsets: ["latin"],
  variable: "--font-serif",
  display: "swap",
});
const jetBrainsMono = JetBrains_Mono({
  subsets: ["latin"],
  variable: "--font-mono",
  display: "swap",
});
import { Header } from "@/components/layout/header";
import { Footer } from "@/components/layout/footer";
import { AnimatedBackground } from "@/components/ui/animated-background";
import { ThemeProvider } from "@/components/theme-provider";
import { I18nProvider } from "@/lib/i18n/i18n-provider";
import { AuthProvider } from "@/components/auth/auth-context";
import { WorkOSProvider } from "@/components/auth/workos-provider";
import { ErrorBoundary } from "@/components/error/error-boundary";
import { WidgetErrorBoundary } from "@/components/error/widget-error-boundary";
import { LiveRegionProvider } from "@/components/ui/live-region";
import { FeedbackProvider } from "@/components/feedback/feedback-provider";
import { Toaster } from "@/components/ui/sonner";
import { ServiceWorkerRegister } from "@/components/pwa/sw-register";
import { MobileBottomNav } from "@/components/layout/mobile-bottom-nav";
import { IntercomLoader } from "@/components/intercom/intercom-loader";
import { SITE_URL } from "@/lib/site-url";

// Local-dev only (Vercel builds run as production, so this never shows on a
// deployed environment). A red frame makes it obvious you're on localhost.
const IS_LOCAL_DEV = process.env.NODE_ENV !== "production";

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  // Don't set maximumScale — blocking pinch-zoom violates WCAG 1.4.4 (Resize
  // Text). Next.js defaults allow user scaling, which is the correct behavior.
  viewportFit: "cover",
};

// Default social/preview image (N11 discovery). Mukoko Events has no static
// `/og-image.png` — the site's preview card is the ONE shared, dynamic
// OpenGraph template at `/api/og`, brand-parameterised via query params. Using
// it here means every route that doesn't set its own image still resolves to a
// real 1200×630 card instead of a 404 (the N11 "biggest discoverability
// no-go"). `metadataBase` makes this relative URL absolute in the rendered tags.
const DEFAULT_OG_IMAGE =
  "/api/og?type=default&title=Mukoko Events&subtitle=" +
  encodeURIComponent("Together we gather, together we grow") +
  "&url=" +
  encodeURIComponent(SITE_URL.replace(/^https?:\/\//, ""));

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: {
    default: "Mukoko Events - Together we gather, together we grow",
    template: "%s | Mukoko Events",
  },
  description:
    "Discover and host community gatherings, from Harare to London and anywhere your people are. Built in Africa, open to every community: cultural celebrations, faith gatherings, tech meetups, music and family days. A Mukoko product.",
  keywords: [
    "events",
    "gatherings",
    "community",
    "Mukoko",
    "Africa",
    "Zimbabwe",
    "Harare",
    "South Africa",
    "Kenya",
    "Nigeria",
    "Ghana",
    "tech events",
    "cultural events",
    "music festivals",
    "networking",
    "celebrations",
    "Ubuntu",
  ],
  authors: [{ name: "Mukoko", url: "https://mukoko.com" }],
  creator: "Mukoko (Nyuchi Web Services)",
  publisher: "Mukoko Events",
  formatDetection: {
    email: false,
    address: false,
    telephone: false,
  },
  icons: {
    // The single Mukoko icon set, copied byte for byte from mukoko-news/public.
    // mukoko-news is the source of truth. Change it there first, then copy it
    // here (src/__tests__/favicon-parity.test.ts checks the hashes). Do not add
    // app-dir icon files (src/app/icon.*, apple-icon.*) because they would
    // compete with this set.
    icon: [
      { url: "/favicon.svg", type: "image/svg+xml" },
      { url: "/favicon-32.png", sizes: "32x32", type: "image/png" },
      { url: "/favicon-16.png", sizes: "16x16", type: "image/png" },
      { url: "/favicon.ico", sizes: "48x48" },
    ],
    apple: [
      { url: "/apple-touch-icon.png", sizes: "180x180", type: "image/png" },
    ],
  },
  manifest: "/manifest.json",
  openGraph: {
    title: "Mukoko Events - Together we gather, together we grow",
    description:
      "Find your people and host gatherings anywhere. Built in Africa, open to every community.",
    type: "website",
    locale: "en_US",
    url: SITE_URL,
    siteName: "Mukoko Events",
    images: [
      {
        url: DEFAULT_OG_IMAGE,
        width: 1200,
        height: 630,
        alt: "Mukoko Events - community gatherings, built in Africa, open to everyone",
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title: "Mukoko Events - Together we gather, together we grow",
    description:
      "Find your people and host gatherings anywhere. Built in Africa, open to every community. A Mukoko product.",
    site: "@mukoko", // TODO(owner): confirm the Mukoko Events handle
    creator: "@mukoko_app",
    images: [DEFAULT_OG_IMAGE],
  },
  robots: {
    index: true,
    follow: true,
    googleBot: {
      index: true,
      follow: true,
      "max-video-preview": -1,
      "max-image-preview": "large",
      "max-snippet": -1,
    },
  },
  alternates: {
    canonical: SITE_URL,
  },
  category: "events",
};

// Script to prevent flash of wrong theme - runs before React hydration
const themeScript = `
  (function() {
    try {
      var stored = localStorage.getItem('nhimbe-theme');
      var theme;
      if (stored === 'light' || stored === 'dark') {
        theme = stored;
      } else {
        theme = window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
      }
      document.documentElement.classList.add(theme);
    } catch (e) {
      document.documentElement.classList.add('dark');
    }
  })();
`;

// Error boundary fallbacks intentionally use plain <a> tags instead of <Link>
// because Next.js router may have crashed — these must work without React Router.
/* eslint-disable @next/next/no-html-link-for-pages */
function DegradedShell() {
  return (
    <div className="min-h-screen flex flex-col items-center justify-center p-6 text-center">
      <h1 className="font-serif text-2xl font-bold mb-4">Mukoko Events</h1>
      <p className="text-text-secondary mb-6">
        Something went wrong loading the app. Please refresh the page.
      </p>
      <a
        href="/"
        className="px-6 py-3 bg-primary text-primary-foreground rounded-xl font-semibold"
      >
        Refresh
      </a>
    </div>
  );
}

function MinimalNav() {
  return (
    <header className="sticky top-0 z-50 bg-background/70 backdrop-blur-xl border-b border-elevated/50">
      <div className="max-w-300 mx-auto px-6 py-4 flex items-center justify-between">
        <a href="/" className="font-serif text-xl font-bold text-primary">
          Mukoko Events
        </a>
        <nav className="flex items-center gap-4 text-sm text-text-secondary">
          <a href="/events">Events</a>
          <a href="/search">Search</a>
        </nav>
      </div>
    </header>
  );
}
/* eslint-enable @next/next/no-html-link-for-pages */

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head suppressHydrationWarning>
        <script
          id="nhimbe-theme-script"
          suppressHydrationWarning
          dangerouslySetInnerHTML={{ __html: themeScript }}
        />
      </head>
      <body
        className={`${notoSans.variable} ${notoSerif.variable} ${jetBrainsMono.variable} antialiased min-h-dvh flex flex-col`}
      >
        <a
          href="#main-content"
          className="sr-only focus:not-sr-only focus:absolute focus:top-4 focus:left-4 focus:z-[100] focus:px-4 focus:py-2 focus:bg-primary focus:text-primary-foreground focus:rounded-lg focus:font-semibold"
        >
          Skip to main content
        </a>
        <ErrorBoundary fallback={<DegradedShell />}>
          <WorkOSProvider>
            <AuthProvider>
              <ThemeProvider defaultTheme="system">
                <I18nProvider>
                  <LiveRegionProvider>
                    <FeedbackProvider>
                      {/* Animated WebGL contour background disabled for now
                          (per feedback) — falls back to the static gradient
                          the component already uses for reduced-motion users. */}
                      <AnimatedBackground
                        enableAnimation={false}
                        intensity={0.2}
                        speed={0.3}
                      />
                      <WidgetErrorBoundary
                        fallback={<MinimalNav />}
                        name="Header"
                      >
                        <Header />
                      </WidgetErrorBoundary>
                      {/* Layered surfaces: the AnimatedBackground sits behind
                          (-z-9); this page surface floats above it so the animation
                          reads as ambient depth without distracting behind content.
                          Container surfaces (cards, panels) stack above this. A
                          translucent fill (not a backdrop-blur) keeps it cheap. */}
                      <main
                        id="main-content"
                        className="flex-1 relative z-10 pb-16 md:pb-0 bg-background/85"
                      >
                        {children}
                      </main>
                      <WidgetErrorBoundary fallback={null} name="MobileNav">
                        <MobileBottomNav />
                      </WidgetErrorBoundary>
                      <WidgetErrorBoundary fallback={null} name="Footer">
                        <Footer />
                      </WidgetErrorBoundary>
                    </FeedbackProvider>
                  </LiveRegionProvider>
                </I18nProvider>
              </ThemeProvider>
            </AuthProvider>
          </WorkOSProvider>
        </ErrorBoundary>
        <Analytics />
        <CloudflareWebAnalytics />
        <Toaster />
        <ServiceWorkerRegister />
        {/* Intercom only mounts on support pages (/help, /contact, /support). */}
        <IntercomLoader />
        {IS_LOCAL_DEV && (
          <div
            aria-hidden
            className="pointer-events-none fixed inset-0 z-[9998] border-2 border-red-500/70"
          >
            <span className="absolute bottom-2 right-2 rounded-md bg-red-600 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-white shadow">
              Dev
            </span>
          </div>
        )}
      </body>
    </html>
  );
}
