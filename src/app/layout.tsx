import { Metadata } from 'next';
import * as React from 'react';

import '@/styles/globals.css';

import { siteConfig } from '@/constants/config';

// !STARTERCONF Change these default meta
// !STARTERCONF Look at @/constants/config to change them
export const metadata: Metadata = {
  metadataBase: new URL(siteConfig.url),
  title: {
    default: `${siteConfig.title} · Play with friends`,
    template: `%s · ${siteConfig.title}`,
  },
  description: siteConfig.description,
  // private tools behind a login: keep them out of search engines
  robots: { index: false, follow: false },
  icons: {
    icon: [
      { url: '/favicon/icon.svg', type: 'image/svg+xml' },
      { url: '/favicon/favicon.ico', sizes: 'any' },
    ],
    shortcut: '/favicon/favicon-16x16.png',
    apple: '/favicon/apple-touch-icon.png',
  },
  manifest: `/favicon/site.webmanifest`,
};

const CRAFT_THEME_INIT = `(function(){try{var t=localStorage.getItem('dexter.craftTheme');if(t==='dark'||t==='light'){document.documentElement.dataset.craftTheme=t;}}catch(e){}})();`;

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang='id' suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: CRAFT_THEME_INIT }} />
      </head>
      <body>{children}</body>
    </html>
  );
}
