import type { Metadata, Viewport } from 'next';
import '@fontsource-variable/inter';
import '@fontsource-variable/space-grotesk';
import '@fontsource-variable/jetbrains-mono';
import './globals.css';
import './terminal.css';
import './python.css';
import './shell.css';
import './tiles.css';
import './puzzles.css';
import './calm.css';
import { StoreProvider } from '@/components/Store';
import { Shell } from '@/components/Shell';
import { ServiceWorker } from '@/components/ServiceWorker';

const base = process.env.NEXT_PUBLIC_BASE_PATH || '';

export const metadata: Metadata = {
  title: { default: 'LearnD: free interview prep', template: '%s · LearnD' },
  description: 'Free interview preparation: DSA with visual walkthroughs, a study planner, quizzes and progress tracking.',
  manifest: `${base}/manifest.webmanifest`,
  icons: { icon: [{ url: `${base}/icons/icon.svg`, type: "image/svg+xml" }, { url: `${base}/icons/icon-192.png`, sizes: "192x192" }], apple: `${base}/icons/apple-touch-icon.png` },
  appleWebApp: { capable: true, title: 'LearnD', statusBarStyle: 'default' },
};

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  themeColor: '#f6f7f5',
};

// Applies the saved theme before the first paint, so there is no flash.
const themeScript = `try{var t=localStorage.getItem('learnd:theme');if(!t)t='light';document.documentElement.dataset.theme=t}catch(e){document.documentElement.dataset.theme='light'}`;

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" data-theme="light" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeScript }} />
      </head>
      <body>
        <StoreProvider>
          <Shell>{children}</Shell>
        </StoreProvider>
        <ServiceWorker />
      </body>
    </html>
  );
}
