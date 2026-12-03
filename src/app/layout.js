import "../globals.css";
import { headers } from "next/headers";
import { ExpeditionLauncher } from "@/components/expedition/Controls";
import ReusableLayout from "@/reusable-ui/ReusableLayout";
import {
  DEFAULT_DESCRIPTION,
  DEFAULT_OG_IMAGE,
  DEFAULT_KEYWORDS,
  SITE_NAME,
  SITE_URL,
  seoJsonLd,
} from "@/lib/seo";
// import CookieConsent from "@/components/cookies/CookieConsent";


export const viewport = {
  width: "device-width",
  initialScale: 1,
  colorScheme: "dark",
  themeColor: "#CA2280",
};

export const metadata = {
  metadataBase: new URL(SITE_URL),
  applicationName: SITE_NAME,
  title: {
    default: SITE_NAME,
    template: `%s | ${SITE_NAME}`,
  },
  description: DEFAULT_DESCRIPTION,
  keywords: DEFAULT_KEYWORDS,
  authors: [{ name: SITE_NAME, url: SITE_URL }],
  creator: SITE_NAME,
  publisher: SITE_NAME,
  category: "Game development community",
  alternates: {
    canonical: SITE_URL,
  },
  robots: {
    index: true,
    follow: true,
    googleBot: {
      index: true,
      follow: true,
      "max-image-preview": "large",
      "max-snippet": -1,
      "max-video-preview": -1,
    },
  },
  referrer: "origin-when-cross-origin",
  formatDetection: {
    email: false,
    address: false,
    telephone: false,
  },
  openGraph: {
    title: SITE_NAME,
    description: DEFAULT_DESCRIPTION,
    url: SITE_URL,
    siteName: SITE_NAME,
    locale: "en_US",
    type: "website",
    images: [
      {
        url: DEFAULT_OG_IMAGE,
        width: 1200,
        height: 630,
        alt: `${SITE_NAME} game development community`,
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title: SITE_NAME,
    description: DEFAULT_DESCRIPTION,
    images: [DEFAULT_OG_IMAGE],
  },
  icons: {
    icon: [
      {
        url: "/galactic-omnivore-skull-v1-32.png",
        sizes: "32x32",
        type: "image/png",
      },
      {
        url: "/galactic-omnivore-skull-v1-192.png",
        sizes: "192x192",
        type: "image/png",
      },
    ],
    shortcut: "/galactic-omnivore-skull-v1-32.png",
    apple: [
      {
        url: "/galactic-omnivore-skull-v1-180.png",
        sizes: "180x180",
        type: "image/png",
      },
    ],
  },
  manifest: "/manifest.webmanifest",
};

// Create a client component wrapper for ThemeProvider
import ThemeProviderWrapper from "@/components/ThemeProviderWrapper";
import { GoJourney } from "@/components/GoJourney";
import { Toaster } from "@/components/ui/toaster";
import { AnalyticsProvider } from "@/components/analytics/AnalyticsProvider";
import CookieConsent from "@/components/cookies/CookieConsent";

export default async function RootLayout({ children }) {
  const nonce = (await headers()).get("x-nonce") || undefined;
  return (
    <html lang="en" suppressHydrationWarning className="dark">
      <head>
        <script dangerouslySetInnerHTML={{ __html: `!function(w,d,s,u,n,a,b){if(w[n])return;a=w[n]={q:[],t:+new Date,s:[],o:u,track:function(){a.q.push([+new Date].concat([].slice.call(arguments)))},setScope:function(){a.s=[].slice.call(arguments).filter(function(x){return typeof x==="string"});a.q.push([+new Date,"setScope"].concat(a.s))},scope:function(){var c=[].slice.call(arguments);return{track:function(){a.q.push([+new Date].concat([].slice.call(arguments)).concat([{__scope:c}]))}}}};b=d.createElement(s);b.async=1;b.src=u+"/s.js";d.getElementsByTagName(s)[0].parentNode.insertBefore(b,d.getElementsByTagName(s)[0])}(window,document,"script","https://t.whop.tw","whop");whop.setScope("biz_fXnLxutjLKO8jT");whop.track("page");` }} />
      </head>
      <body className="font-sans">
        <script
          nonce={nonce}
          type="application/ld+json"
          dangerouslySetInnerHTML={{
            __html: JSON.stringify(seoJsonLd),
          }}
        />
        <ThemeProviderWrapper>
          <AnalyticsProvider nonce={nonce}>
            {process.env.NODE_ENV === "development" && <ExpeditionLauncher />}<GoJourney /><ReusableLayout>{children}</ReusableLayout>
            <Toaster />
            <CookieConsent />
          </AnalyticsProvider>
        </ThemeProviderWrapper>
      </body>
    </html>
  );
}
