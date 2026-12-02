import type { Metadata, Viewport } from 'next';
import type { ReactNode } from 'react';
import './globals.css';

export const metadata: Metadata = {
  title: 'Afterglow — sunset forecast',
  description:
    'Will tonight’s sunset be worth watching? A 0–100 sunset score from cloud layers, the western light path and air clarity.',
};

export const viewport: Viewport = { themeColor: '#14111f', width: 'device-width', initialScale: 1 };

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
