import { INSTAGRAM_URL, PRODUCT_PRICE, SITE_URL } from '@stoncrops/shared';
import type { Review } from '@stoncrops/types';
import type { StockMap } from './catalog';
import { FAQS } from './faqs';

/** Serialise JSON-LD so that text such as "</script>" in a review cannot break out of the tag. */
export function jsonLd(data: unknown): string {
  return JSON.stringify(data).replace(/</g, '\\u003c');
}

export function organizationSchema() {
  return {
    '@context': 'https://schema.org',
    '@type': 'OnlineStore',
    '@id': `${SITE_URL}/#organization`,
    name: 'STONCROPS',
    alternateName: ['Stone Crops', 'Stonecrops'], // spelling on the garment label and Instagram
    url: SITE_URL,
    logo: `${SITE_URL}/icon-512.png`,
    email: 'contact@stoncrops.com',
    sameAs: [INSTAGRAM_URL],
  };
}

export function faqSchema() {
  return {
    '@context': 'https://schema.org',
    '@type': 'FAQPage',
    mainEntity: FAQS.map((f) => ({
      '@type': 'Question',
      name: f.question,
      acceptedAnswer: { '@type': 'Answer', text: f.answer },
    })),
  };
}

export function productSchema(reviews: Review[], stock: StockMap | null) {
  const soldOut = stock !== null && Object.values(stock).every((s) => s === 'sold_out');
  const image = (file: string) => `${SITE_URL}/images/product/${file}`;

  return {
    '@context': 'https://schema.org',
    '@type': 'Product',
    '@id': `${SITE_URL}/#product`,
    name: 'STONCROPS Embroidered Edition Oversized Full-Sleeve T-Shirt',
    description:
      'Oversized full-sleeve drop-shoulder T-shirt in Loopnet fabric with floral embroidery on both sleeves. Available in Off-White and Jet Black, sizes S, M and L.',
    image: [
      image('white-front.jpeg'),
      image('white-embroidery.jpeg'),
      image('white-back.webp'),
      image('black-front.jpeg'),
      image('black-embroidery.jpeg'),
      image('black-back.webp'),
    ],
    sku: 'SC-EMB',
    brand: { '@type': 'Brand', name: 'STONCROPS' },
    category: 'Apparel & Accessories > Clothing > Shirts & Tops',
    material: 'Loopnet',
    color: ['Off-White', 'Jet Black'],
    size: ['S', 'M', 'L'],
    offers: {
      '@type': 'Offer',
      url: SITE_URL,
      priceCurrency: 'INR',
      price: PRODUCT_PRICE,
      availability: soldOut ? 'https://schema.org/OutOfStock' : 'https://schema.org/InStock',
      itemCondition: 'https://schema.org/NewCondition',
      seller: { '@id': `${SITE_URL}/#organization` },
      shippingDetails: {
        '@type': 'OfferShippingDetails',
        shippingRate: { '@type': 'MonetaryAmount', value: 0, currency: 'INR' },
        shippingDestination: { '@type': 'DefinedRegion', addressCountry: 'IN' },
        deliveryTime: {
          '@type': 'ShippingDeliveryTime',
          handlingTime: { '@type': 'QuantitativeValue', minValue: 1, maxValue: 2, unitCode: 'DAY' },
          transitTime: { '@type': 'QuantitativeValue', minValue: 2, maxValue: 6, unitCode: 'DAY' },
        },
      },
    },
    // Star ratings are sent to Google only when real published reviews exist.
    ...(reviews.length > 0 && {
      aggregateRating: {
        '@type': 'AggregateRating',
        ratingValue: (reviews.reduce((sum, r) => sum + r.rating, 0) / reviews.length).toFixed(1),
        reviewCount: reviews.length,
      },
      review: reviews.slice(0, 5).map((r) => ({
        '@type': 'Review',
        author: { '@type': 'Person', name: r.customerName },
        datePublished: r.createdAt.slice(0, 10),
        reviewRating: { '@type': 'Rating', ratingValue: r.rating, bestRating: 5 },
        reviewBody: r.comment,
      })),
    }),
  };
}
