import type { MetadataRoute } from 'next'
import { SITE_URL } from '@/lib/site'

// Only public marketing pages belong here. Sign-in, sign-up and everything
// behind login stay out, matching the Disallow rules in robots.ts.
export default function sitemap(): MetadataRoute.Sitemap {
  return [
    {
      url: SITE_URL,
      changeFrequency: 'monthly',
      priority: 1,
    },
  ]
}
