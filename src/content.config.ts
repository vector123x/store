import { defineCollection } from 'astro:content';
import { glob } from 'astro/loaders';
import { z } from 'astro/zod';
import { icons } from './lib/highlights';

const text = z.string().trim().min(1);
const highlight = z.object({
  icon: z.enum(Object.keys(icons) as [keyof typeof icons, ...(keyof typeof icons)[]]),
  title: text,
  description: text
});
const locale = z.object({
  name: text, tagline: text, description: text,
  badges: z.array(text).length(3),
  highlights: z.array(highlight).min(4),
  faqs: z.array(z.object({ q: text, a: text })).min(2)
});
const image = z.string().regex(/^\/images\/[a-z0-9-]+\/[a-z0-9-]+\.webp$/);
const gallery = z.array(z.object({ src: image, alt: text })).min(1);
const store = z.object({
  package: text,
  name: z.object({ en: text.optional(), zh: text }),
  url: z.url().startsWith('https://'),
  privacy: z.url().startsWith('https://'),
  privacyLang: z.enum(['en', 'zh-CN']),
  version: text.nullable(),
  versionReleasedAt: z.iso.date().optional()
});

const googlePlay = store.extend({
  usPrice: z.number().nonnegative().optional(),
  priceCheckedAt: z.iso.date().optional()
}).refine(s => (s.usPrice === undefined) === (s.priceCheckedAt === undefined),
  'Set the US download price and verification date together');

const apps = defineCollection({
  loader: glob({ pattern: '*.yaml', base: './src/content/apps' }),
  schema: z.object({
    category: z.enum(['visual', 'tools', 'efficiency', 'puzzle', 'life']),
    applicationCategory: z.enum([
      'BusinessApplication', 'CommunicationApplication', 'DesignApplication', 'DesktopEnhancementApplication',
      'DeveloperApplication', 'EducationalApplication', 'EntertainmentApplication', 'FinanceApplication',
      'GameApplication', 'HealthApplication', 'LifestyleApplication', 'MultimediaApplication',
      'ReferenceApplication', 'SecurityApplication', 'SportsApplication', 'UtilitiesApplication'
    ]).optional(),
    visible: z.boolean(),
    featured: z.boolean(),
    order: z.number().int().nonnegative(),
    publishedAt: z.iso.date().nullable(),
    icon: image,
    accent: z.string().regex(/^#[0-9a-f]{6}$/i),
    platforms: z.object({ googlePlay: googlePlay.optional(), harmonyOS: store.optional() })
      .refine(p => p.googlePlay || p.harmonyOS, 'A public store is required'),
    screenshots: z.object({ en: gallery, zh: gallery }),
    en: locale,
    zh: locale
  })
});
export const collections = { apps };
