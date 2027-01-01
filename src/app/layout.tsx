// src/app/layout.tsx
import type { Metadata, Viewport } from 'next';
import './globals.css';
import { Toaster } from 'react-hot-toast'
import { PerformanceMonitor } from '@/components/ui/PerformanceMonitor';

// Import Header and Footer
import Header from '@/components/layout/Header';
import Footer from '@/components/layout/Footer';
import { CustomBuildResumeBar } from '@/components/services/CustomBuildResumeBar';
import { CurrencyProvider } from '@/contexts/CurrencyContext';
import { CustomBuildProvider } from '@/contexts/CustomBuildContext';
import { HomepageProvider } from '@/contexts/HomepageContext';
import GoogleAnalytics from '@/components/GoogleAnalytics';
import AnalyticsTracker from '@/components/AnalyticsTracker';
import { ActivityTracker } from '@/components/homepage/ActivityTracker';
import SEOStructuredData from '@/components/SEOStructuredData';
import { QuickContactFAB } from '@/components/ui/FloatingCTA';
import { CookieConsentBanner } from '@/components/ui/CookieConsentBanner';
import StartupFunnelClient from '@/components/marketing/StartupFunnelClient';
import { ThemeProvider } from '@/contexts/ThemeContext'
import ScrollRestore from '@/components/ui/ScrollRestore'
import NextAuthProvider from '@/providers/NextAuthProvider';

// ✅ Enhanced metadata for SEO and accessibility
export const metadata: Metadata = {
  // ✅ THE FIX: Resolves relative images to absolute URLs automatically
  metadataBase: new URL('https://hexadigitall.com'),
  
  title: {
    default: 'Hexadigitall | Business Planning, Web Dev & Digital Marketing',
    template: '%s | Hexadigitall'
  },
  description: 'Your all-in-one global digital partner, turning ideas into reality. Expert web development, digital marketing, and business planning services.',
  keywords: ['web development', 'digital marketing', 'business planning', 'Nigeria', 'technology', 'courses'],
  authors: [{ name: 'Hexadigitall Team' }],
  creator: 'Hexadigitall',
  publisher: 'Hexadigitall',
  robots: {
    index: true,
    follow: true,
    googleBot: {
      index: true,
      follow: true,
      'max-video-preview': -1,
      'max-image-preview': 'large',
      'max-snippet': -1,
    },
  },
  openGraph: {
    type: 'website',
    locale: 'en_US',
    url: 'https://hexadigitall.com',
    siteName: 'Hexadigitall',
    title: 'Hexadigitall | Business Planning, Web Dev & Digital Marketing',
    description: 'Your all-in-one global digital partner, turning ideas into reality.',
    images: [{
      url: '/digitall_partner.png', // This will now work thanks to metadataBase
      width: 1200,
      height: 630,
      alt: 'Hexadigitall - Your Digital Partner',
      type: 'image/png'
    }],
  },
  twitter: {
    card: 'summary_large_image',
    title: 'Hexadigitall | Your Digital Partner',
    description: 'Expert web development, digital marketing, and business planning services in Nigeria.',
    images: ['/digitall_partner.png'],
  },
  icons: {
    icon: [
      { url: '/favicon-16x16.png', sizes: '16x16', type: 'image/png' },
      { url: '/favicon-32x32.png', sizes: '32x32', type: 'image/png' },
      { url: '/android-chrome-192x192.png', sizes: '192x192', type: 'image/png' },
      { url: '/android-chrome-512x512.png', sizes: '512x512', type: 'image/png' },
    ],
    apple: [
      { url: '/apple-touch-icon.png', sizes: '180x180', type: 'image/png' },
    ],
    other: [
      {
        rel: 'mask-icon',
        url: '/hexadigitall-logo.svg',
        color: '#0A4D68',
      },
    ],
  },
  manifest: '/manifest.json',
  alternates: {
    types: {
      'application/rss+xml': [{ url: '/blog/rss.xml', title: 'Hexadigitall Blog RSS Feed' }],
    },
  },
};

export const viewport: Viewport = {
  themeColor: '#0A4D68',
  initialScale: 1,
  width: 'device-width',
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const FB_APP_ID = process.env.NEXT_PUBLIC_FB_APP_ID;
  return (
    <html lang="en" className="scroll-smooth" suppressHydrationWarning={true}>
      <head>
        {/* Facebook App ID for link previews */}
        {FB_APP_ID ? (
          <meta property="fb:app_id" content={FB_APP_ID} />
        ) : null}
        {/* JSON-LD: Organization & WebSite */}
        <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify({
          '@context': 'https://schema.org',
          '@type': 'Organization',
          name: 'Hexadigitall',
          url: 'https://hexadigitall.com',
          logo: 'https://hexadigitall.com/hexadigitall-logo.svg',
          sameAs: [
            'https://www.facebook.com/',
            'https://www.instagram.com/',
            'https://www.linkedin.com/company/'
          ]
        }) }} />
        <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify({
          '@context': 'https://schema.org',
          '@type': 'WebSite',
          name: 'Hexadigitall',
          url: 'https://hexadigitall.com',
          potentialAction: {
            '@type': 'SearchAction',
            target: 'https://hexadigitall.com/search?q={search_term_string}',
            'query-input': 'required name=search_term_string'
          }
        }) }} />
        {/* Preload critical resources */}
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        <link rel="preconnect" href="https://cdn.sanity.io" />
        
        {/* DNS prefetch for external domains */}
        <link rel="dns-prefetch" href="//images.unsplash.com" />
        <link rel="dns-prefetch" href="//puzezel0.apicdn.sanity.io" />
        
        {/* Resource hints for performance */}
        <link rel="prefetch" href="/contact" />
        <link rel="prefetch" href="/services" />
        
        {/* Comprehensive Favicon Configuration */}
        {/* Modern browsers - Next.js will auto-generate these */}
        <link rel="icon" href="/favicon.ico" sizes="32x32" />
        <link rel="icon" type="image/png" href="/favicon-16x16.png" sizes="16x16" />
        <link rel="icon" type="image/png" href="/favicon-32x32.png" sizes="32x32" />
        
        {/* Apple devices */}
        <link rel="apple-touch-icon" href="/apple-touch-icon.png" sizes="180x180" />
        <link rel="apple-touch-icon" href="/android-chrome-192x192.png" sizes="192x192" />
        
        {/* Android devices */}
        <link rel="icon" type="image/png" href="/android-chrome-192x192.png" sizes="192x192" />
        <link rel="icon" type="image/png" href="/android-chrome-512x512.png" sizes="512x512" />
        
        {/* Web App Manifest */}
        <link rel="manifest" href="/manifest.json" />
        
        {/* Anti-flash theme initialisation — must run before first paint */}
        <script dangerouslySetInnerHTML={{ __html: `(function(){try{var t=localStorage.getItem('theme');if(t==='dark'||((!t||t==='system')&&window.matchMedia('(prefers-color-scheme:dark)').matches)){document.documentElement.classList.add('dark')}}catch(e){}})();` }} />

        {/* Safari Pinned Tab */}
        <link rel="mask-icon" href="/hexadigitall-logo.svg" color="#0A4D68" />
        
        {/* Windows Tiles */}
        <meta name="msapplication-TileColor" content="#0A4D68" />
        <meta name="msapplication-TileImage" content="/android-chrome-192x192.png" />
        <meta name="msapplication-config" content="/browserconfig.xml" />
        
        {/* Theme color for mobile browsers */}
        <meta name="theme-color" content="#0A4D68" />
        <meta name="mobile-web-app-capable" content="yes" />
        <meta name="apple-mobile-web-app-status-bar-style" content="default" />
      </head>
      
      <body 
        className="font-body bg-white dark:bg-slate-900 text-darkText dark:text-slate-200 antialiased transition-colors duration-300" 
        suppressHydrationWarning={true}
      >
        {/* Skip to main content link for screen readers */}
        <a
          href="#main-content"
          className="sr-only focus:not-sr-only focus:absolute focus:top-4 focus:left-4 focus:z-50 focus:px-4 focus:py-2 focus:bg-primary focus:text-white focus:rounded-lg focus:shadow-lg transition-all"
        >
          Skip to main content
        </a>
        
        <ThemeProvider>
        <NextAuthProvider>
        <CurrencyProvider>
          <CustomBuildProvider>
            {/* Google Analytics */}
            <GoogleAnalytics />
              {/* Analytics tracking for admin dashboard */}
              <AnalyticsTracker />
              {/* Activity tracker for homepage recent activity widget */}
              <ActivityTracker />
              
              {/* SEO Structured Data */}
              <SEOStructuredData />
              
              {/* Performance monitoring in development */}
              <PerformanceMonitor />
              
              <Header />
              <CustomBuildResumeBar />
              <main id="main-content" role="main" tabIndex={-1}>
                <HomepageProvider>
                  {children}
                </HomepageProvider>
              </main>
              <Footer />
              {/* Global scroll restoration (prevents refresh jumping to footer) */}
              <ScrollRestore />
              {/* Global funnel tracker (client-only) */}
              <StartupFunnelClient />
              {/* Floating CTA for conversion optimization */}
              <QuickContactFAB />
              <CookieConsentBanner />
            
            {/* Toast notifications with better accessibility */}
            <Toaster 
              position="top-right"
              toastOptions={{
                duration: 4000,
                style: {
                  background: '#10B981',
                  color: '#fff',
                  fontSize: '16px',
                  padding: '16px',
                  borderRadius: '8px',
                  boxShadow: '0 10px 25px rgba(0, 0, 0, 0.1)',
                },
                success: {
                  iconTheme: {
                    primary: '#fff',
                    secondary: '#10B981',
                  },
                },
                error: {
                  style: {
                    background: '#EF4444',
                  },
                },
              }}
              containerStyle={{
                top: '80px', // Account for header height
              }}
            />
          </CustomBuildProvider>
        </CurrencyProvider>
        </NextAuthProvider>
        </ThemeProvider>
      </body>
    </html>
  );
}