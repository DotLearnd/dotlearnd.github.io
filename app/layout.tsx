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
  title: { default: 'Korkai: free interview prep', template: '%s · Korkai' },
  description: 'Free interview preparation: DSA with visual walkthroughs, a study planner, quizzes and progress tracking.',
  manifest: `${base}/manifest.webmanifest`,
  metadataBase: new URL('https://dotlearnd.github.io'),
  icons: { icon: [{ url: `${base}/icons/korkai-icon.svg`, type: "image/svg+xml" }, { url: `${base}/icons/korkai-192.png`, sizes: "192x192" }], apple: `${base}/icons/korkai-apple-touch.png` },
  openGraph: {
    type: 'website',
    siteName: 'Korkai',
    title: 'Korkai: free interview prep',
    description: 'Free interview preparation: DSA with visual walkthroughs, a study planner, quizzes and progress tracking.',
    images: [{ url: `${base}/og.png`, width: 1200, height: 630, alt: 'Korkai, கொற்கை: free interview prep for tech roles' }],
  },
  twitter: { card: 'summary_large_image', title: 'Korkai: free interview prep', images: [`${base}/og.png`] },
  appleWebApp: { capable: true, title: 'Korkai', statusBarStyle: 'default' },
};

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  themeColor: '#f6f7f5',
};

// Runs before the first paint. First, once per browser, copies anything saved under the old
// name (LearnD used `learnd:` keys) to the matching `korkai:` key, so progress, settings and
// drafts carry over after the rename; the old keys are left in place. Then applies the saved
// theme, so there is no flash.
const themeScript = `try{var L=localStorage;if(!L.getItem('korkai:moved')){var ks=[];for(var i=0;i<L.length;i++)ks.push(L.key(i));for(var j=0;j<ks.length;j++){var k=ks[j];if(k&&k.indexOf('learnd:')===0){var n='korkai:'+k.slice(7);if(L.getItem(n)===null)L.setItem(n,L.getItem(k))}}L.setItem('korkai:moved','1')}}catch(e){}
try{var t=localStorage.getItem('korkai:theme');if(!t)t='light';document.documentElement.dataset.theme=t}catch(e){document.documentElement.dataset.theme='light'}`;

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
