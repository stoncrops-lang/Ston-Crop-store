import type { Metadata } from 'next';
import { Header } from '../components/Header';
import { Story } from '../components/story/Story';
import { ThreadSection } from '../components/ThreadSection';
import { FitSection } from '../components/FitSection';
import { CareSection } from '../components/CareSection';
import { ProductGallery } from '../components/ProductGallery';
import { ProductPurchaseCard } from '../components/ProductPurchaseCard';
import { CustomerReviews } from '../components/CustomerReviews';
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
    <main className="min-h-screen bg-cream-50 pb-[72px] md:pb-0">
      {[productSchema(reviews, stock), organizationSchema(), faqSchema()].map((schema, i) => (
        <script key={i} type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLd(schema) }} />
      ))}
      <VisitTracker />
      <Header overlay />
      <Story stock={stock} />
      <p className="bg-obsidian-950 text-white text-center text-[15px] font-medium px-5 py-3.5">{announcement}</p>
      <ThreadSection />
      <FitSection stock={stock} />
      <CareSection />
      <section id="product" className="bg-white">
        <div className="px-5 sm:px-10 lg:px-14 py-16 lg:py-24 grid lg:grid-cols-[1.35fr_1fr] gap-10 lg:gap-16 items-start">
          <ProductGallery />
          <div className="lg:sticky lg:top-24">
            <ProductPurchaseCard stock={stock} />
          </div>
        </div>
      </section>
      <CustomerReviews reviews={reviews} />
      <Faq />
      <Footer />
      <MobileStickyPurchaseBar stock={stock} />
    </main>
  );
}
