import type { Metadata, Viewport } from 'next';
import type { ReactNode } from 'react';
import './globals.css';

export const metadata: Metadata = {
  title: 'Afterglow — sunset forecast',
  description:
    'Will tonight’s sunset be worth watching? A 0–100 sunset score from cloud layers, the western light path and air clarity.',
  // PWA: lets phones "Add to Home Screen" (required for Web Push on iOS).
  manifest: '/manifest.webmanifest',
  icons: { icon: '/icon-192.png', apple: '/icon-192.png' },
  appleWebApp: { capable: true, title: 'Afterglow', statusBarStyle: 'black-translucent' },
};

export const viewport: Viewport = { themeColor: '#14111f', width: 'device-width', initialScale: 1 };

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
