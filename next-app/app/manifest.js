import { fetchInstituteServer } from '../lib/server/institute';

export default async function manifest() {
  const institute = await fetchInstituteServer();
  const appName = institute?.name || 'Mahesh IES Academy';
  const shortName = appName.length > 15 ? 'Mahesh IES' : appName;

  return {
    name: appName,
    short_name: shortName,
    description: institute?.slogan || 'Online Learning Management System, Mock Tests & PYQs',
    start_url: '/',
    scope: '/',
    display: 'standalone',
    orientation: 'any',
    background_color: '#ffffff',
    theme_color: '#1e3a8a',
    categories: ['education'],
    icons: [
      {
        src: '/icons/icon-192.png',
        sizes: '192x192',
        type: 'image/png',
        purpose: 'any',
      },
      {
        src: '/icons/icon-512.png',
        sizes: '512x512',
        type: 'image/png',
        purpose: 'any maskable',
      },
    ],
  };
}
