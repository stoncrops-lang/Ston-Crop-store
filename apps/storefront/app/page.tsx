import type { Metadata } from 'next';
import { Instagram, Sparkles } from 'lucide-react';
import { INSTAGRAM_HANDLE, INSTAGRAM_URL } from '@stoncrops/shared';
import { Header } from '../components/Header';
import { ProductGallery } from '../components/ProductGallery';
import { ProductPurchaseCard } from '../components/ProductPurchaseCard';
import { ProductDetailsAccordion } from '../components/ProductDetailsAccordion';
import { CustomerReviews } from '../components/CustomerReviews';
import { BrandStory } from '../components/BrandStory';
import { Faq } from '../components/Faq';
import { Footer } from '../components/Footer';
import { MobileStickyPurchaseBar } from '../components/MobileStickyPurchaseBar';
import { VisitTracker } from '../components/VisitTracker';
import { getAnnouncement, getApprovedReviews, getStock } from '../lib/catalog';
import { faqSchema, jsonLd, organizationSchema, productSchema } from '../lib/seo';

export const metadata: Metadata = { alternates: { canonical: '/' } };

// Rebuilt in the background at most every 5 minutes, so pages load instantly
// while stock, reviews and the announcement stay fresh.
export const revalidate = 300;

export default async function StorefrontPage() {
  const [reviews, stock, announcement] = await Promise.all([getApprovedReviews(), getStock(), getAnnouncement()]);

  return (
    <main className="min-h-screen bg-cream-50 flex flex-col pb-20 md:pb-0">
      {[productSchema(reviews, stock), organizationSchema(), faqSchema()].map((schema, i) => (
        <script key={i} type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLd(schema) }} />
      ))}
      <VisitTracker />

      <div className="bg-obsidian-950 text-white text-[10px] sm:text-[11px] uppercase tracking-[0.2em] font-semibold py-2 px-3 sm:px-4 text-center flex items-center justify-center gap-2 border-b border-zinc-800">
        <Sparkles className="w-3 h-3 sm:w-3.5 sm:h-3.5 text-burgundy-400 shrink-0" aria-hidden />
        <span className="truncate">{announcement}</span>
        <a
          href={INSTAGRAM_URL}
          target="_blank"
          rel="noopener noreferrer"
          className="hidden sm:inline-flex items-center gap-1 text-burgundy-300 hover:text-white transition-colors"
        >
          <Instagram className="w-3 h-3" aria-hidden />
          <span>{INSTAGRAM_HANDLE}</span>
        </a>
      </div>

      <Header />

      <section id="product" className="pt-4 sm:pt-8 md:pt-10 pb-10 sm:pb-16 md:pb-24 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 w-full">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-14 items-start">
          <div className="lg:col-span-7 lg:sticky lg:top-24">
            <ProductGallery />
          </div>
          <div className="lg:col-span-5 space-y-6 sm:space-y-8">
            <ProductPurchaseCard stock={stock} />
            <ProductDetailsAccordion />
          </div>
        </div>
      </section>

      <CustomerReviews reviews={reviews} />
      <Faq />
      <BrandStory />
      <Footer />
      <MobileStickyPurchaseBar stock={stock} />
    </main>
  );
}
