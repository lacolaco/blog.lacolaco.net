import { z } from 'astro/zod';
import { POST_LOCALES, type Locale as PostLocale } from './locale';

export const Locale = z.enum(POST_LOCALES);
export type Locale = PostLocale;

export const Tag = z.object({
  id: z.string(),
  name: z.string(),
  color: z.string(),
  description: z.string().nullable(),
});

export type Tag = z.infer<typeof Tag>;

export const Tags = z.array(Tag);
export type Tags = z.infer<typeof Tags>;

export const Channel = z.object({
  id: z.string(),
  name: z.string(),
  color: z.string(),
  description: z.string().nullable(),
});
export type Channel = z.infer<typeof Channel>;

export const Channels = z.array(Channel);
export type Channels = z.infer<typeof Channels>;

export const PostFrontmatter = z
  .object({
    title: z.string(),
    slug: z.string(),
    icon: z.string().optional(),
    created_time: z.string().transform((val) => new Date(val)),
    last_edited_time: z.string().transform((val) => new Date(val)),
    channels: z.array(z.string()).optional(),
    tags: z.array(z.string()),
    published: z.boolean(),
    locale: z.string().optional(),
    canonical_url: z.string().optional(),
    notion_url: z.string().optional(),
    features: z
      .object({
        tweet: z.boolean().default(false),
        mermaid: z.boolean().default(false),
        katex: z.boolean().default(false),
      })
      .optional(),
  })
  .passthrough();

export type PostFrontmatterIn = z.input<typeof PostFrontmatter>;
export type PostFrontmatterOut = z.output<typeof PostFrontmatter>;
