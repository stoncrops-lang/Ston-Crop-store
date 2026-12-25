import type { Metadata, Viewport } from 'next';
import { Inter, Manrope } from 'next/font/google';
import './globals.css';
import { CartProvider } from '../lib/cart-context';
import { CartDrawer } from '../components/CartDrawer';
import { CheckoutDrawer } from '../components/CheckoutDrawer';
import { SizeGuideModal } from '../components/SizeGuideModal';
import { SITE_URL } from '@stoncrops/shared';

const inter = Inter({ subsets: ['latin'], display: 'swap', variable: '--font-inter' });
const manrope = Manrope({ subsets: ['latin'], display: 'swap', variable: '--font-manrope' });

const title = 'Oversized Embroidered Full-Sleeve T-Shirt | STONCROPS India';
const description =
  'Oversized full-sleeve T-shirt with floral embroidery on both sleeves. Off-White or Jet Black, sizes S to L. ₹1,199 with free shipping across India.';

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: { default: title, template: '%s | STONCROPS' },
  description,
  applicationName: 'STONCROPS',
  openGraph: {
    title,
    description,
    url: '/',
    siteName: 'STONCROPS',
    locale: 'en_IN',
    type: 'website',
    images: [{ url: '/og.jpg', width: 1200, height: 630, alt: 'STONCROPS embroidered T-shirt in Off-White and Jet Black' }],
  },
  twitter: { card: 'summary_large_image', title, description, images: ['/og.jpg'] },
  robots: { index: true, follow: true, googleBot: { index: true, follow: true, 'max-image-preview': 'large' } },
  // Google Search Console gives you this code; set it in Vercel to prove you own the site.
  verification: { google: process.env.GOOGLE_SITE_VERIFICATION },
};

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  themeColor: '#FAF8F5',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en-IN" className="scroll-smooth" data-scroll-behavior="smooth">
      <body className={`${inter.variable} ${manrope.variable} font-sans bg-cream-50 text-obsidian-950 selection:bg-burgundy-700 selection:text-white min-h-screen overflow-x-hidden antialiased`}>
        <CartProvider>
          {children}
          <CartDrawer />
          <CheckoutDrawer />
          <SizeGuideModal />
        </CartProvider>
      </body>
    </html>
  );
}
