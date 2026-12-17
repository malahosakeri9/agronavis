import type { Metadata, Viewport } from 'next';
import './globals.css';
import { AppProviders } from '@/components/providers/AppProviders';
import { Navbar } from '@/components/layout/Navbar';
import { OfflineInstallBanner } from '@/components/layout/OfflineInstallBanner';

export const metadata: Metadata = {
  title: 'AgroNavis — AI Crop Disease Detection & Farm Advisory Platform',
  description:
    'Multilingual, offline-capable Precision Agriculture PWA with 6-stage CLIP + ResNet18 disease detection, Leaflet + Turf.js field mapping, soil NPK & yield advisory, and Gemini agronomy chat.',
  manifest: '/manifest.json',
  icons: {
    icon: '/icons/icon-192.svg',
    apple: '/icons/icon-192.svg',
  },
};

export const viewport: Viewport = {
  themeColor: '#255524',
  width: 'device-width',
  initialScale: 1,
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body className="min-h-screen bg-agro-50 text-agro-900 antialiased">
        <AppProviders>
          <Navbar />
          <OfflineInstallBanner />
          <main className="mx-auto max-w-7xl px-4 py-6 pb-28 lg:pb-10">{children}</main>
        </AppProviders>
      </body>
    </html>
  );
}
