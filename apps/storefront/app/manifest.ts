import type { MetadataRoute } from 'next';

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: 'STONCROPS',
    short_name: 'STONCROPS',
    description: 'Embroidered oversized T-shirts',
    start_url: '/',
    display: 'browser',
    background_color: '#FDFBF7',
    theme_color: '#FAF8F5',
    icons: [{ src: '/icon-512.png', sizes: '512x512', type: 'image/png' }],
  };
}
