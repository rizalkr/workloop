import type { Metadata, Viewport } from 'next';
import { Inter, JetBrains_Mono } from 'next/font/google';
import type { ReactNode } from 'react';
import { LocaleProvider } from '@/components/locale-provider';
import { PwaRegistrar } from '@/components/pwa-registrar';
import { ThemeProvider } from '@/components/theme-provider';
import './globals.css';

const inter = Inter({
  subsets: ['latin'],
  variable: '--font-inter',
  display: 'swap',
});

const jetbrainsMono = JetBrains_Mono({
  subsets: ['latin'],
  variable: '--font-jetbrains-mono',
  display: 'swap',
});

function resolveMetadataBase(): URL {
  const fallback = 'https://www.workloop.my.id';
  const raw = process.env.NEXT_PUBLIC_APP_URL?.trim();
  if (!raw) return new URL(fallback);
  try {
    return new URL(raw);
  } catch {
    return new URL(fallback);
  }
}

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  themeColor: [
    { media: '(prefers-color-scheme: light)', color: '#F8FAFC' },
    { media: '(prefers-color-scheme: dark)', color: '#090D16' },
  ],
};

export const metadata: Metadata = {
  metadataBase: resolveMetadataBase(),
  applicationName: 'Workloop',
  title: {
    default: 'Workloop — Task, Schedule & Revision Tracker',
    template: '%s | Workloop',
  },
  description:
    'Personal-first workspace for projects, recurring schedules, and versioned revision tracking.',
  appleWebApp: {
    capable: true,
    statusBarStyle: 'black-translucent',
    title: 'Workloop',
  },
  openGraph: {
    type: 'website',
    siteName: 'Workloop',
    title: 'Workloop — Task, Schedule & Revision Tracker',
    description:
      'Personal-first workspace for projects, recurring schedules, and versioned revision tracking.',
    images: [
      {
        url: '/og-image.png',
        width: 1200,
        height: 630,
        alt: 'Workloop — Task, Schedule & Versioned Deliverable Revision Tracker',
      },
    ],
  },
  twitter: {
    card: 'summary_large_image',
    title: 'Workloop — Task, Schedule & Revision Tracker',
    description:
      'Personal-first workspace for projects, recurring schedules, and versioned revision tracking.',
    images: ['/og-image.png'],
  },
};

const THEME_INIT_SCRIPT = `
(function(){
  try {
    var mode = localStorage.getItem('workloop-theme') || 'system';
    var isDark = mode === 'dark' || (mode === 'system' && window.matchMedia('(prefers-color-scheme: dark)').matches);
    if (isDark) document.documentElement.classList.add('dark');
    var locale = localStorage.getItem('workloop-locale') === 'en' ? 'en' : 'id';
    document.documentElement.lang = locale;
  } catch (e) {}
})();
`;

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="id" className={`${inter.variable} ${jetbrainsMono.variable}`} suppressHydrationWarning>
      <head>
        <link rel="icon" href="/icons/icon.svg?v=2" type="image/svg+xml" />
        <link rel="icon" href="/favicon.ico?v=2" sizes="48x48" />
        <link rel="shortcut icon" href="/favicon.ico?v=2" />
        <link rel="icon" href="/icons/icon-192.png?v=2" sizes="192x192" type="image/png" />
        <link rel="apple-touch-icon" href="/apple-touch-icon.png?v=2" sizes="180x180" />
        <link rel="manifest" href="/manifest.json" />
        <script dangerouslySetInnerHTML={{ __html: THEME_INIT_SCRIPT }} />
      </head>
      <body className="min-h-screen antialiased selection:bg-indigo-500/20 selection:text-indigo-600 dark:selection:text-indigo-300">
        <ThemeProvider>
          <LocaleProvider>{children}</LocaleProvider>
          <PwaRegistrar />
        </ThemeProvider>
      </body>
    </html>
  );
}
