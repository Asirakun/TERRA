import type { Metadata } from 'next';
import '@fontsource-variable/plus-jakarta-sans';
import './globals.css';
import './readability.css';
import './coastal.css';
import './workspace-polish.css';
import { TerraProvider } from '@/components/terra-provider';
import { AppShell } from '@/components/app-shell';
import { buildConfiguration } from '@/lib/build-config';

export const metadata: Metadata = {
  metadataBase: new URL(buildConfiguration(process.env).siteUrl),
  title: { default: 'TERRA — Climate Digital Twin', template: '%s · TERRA' },
  description: 'Laboratorium adaptasi iklim: eksplorasi genangan pesisir, uji intervensi virtual, dan bandingkan skenario dengan data dan asumsi yang transparan.',
  applicationName: 'TERRA',
  robots: { index: false, follow: false },
  icons: { icon: '/icon.svg' },
};
export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) { return <html lang="id"><body><TerraProvider><AppShell>{children}</AppShell></TerraProvider></body></html>; }
