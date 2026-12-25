import type { MetadataRoute } from 'next';
import { SITE_URL } from '@stoncrops/shared';
import { POLICIES } from '../lib/policies';

export default function sitemap(): MetadataRoute.Sitemap {
  return [
    {
      url: SITE_URL,
      images: ['white-front.jpeg', 'white-embroidery.jpeg', 'black-front.jpeg', 'black-embroidery.jpeg'].map(
        (file) => `${SITE_URL}/images/product/${file}`
      ),
    },
    { url: `${SITE_URL}/contact` },
    ...Object.keys(POLICIES).map((slug) => ({ url: `${SITE_URL}/policies/${slug}` })),
  ];
}
