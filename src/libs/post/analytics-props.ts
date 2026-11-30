import type { PostIdentity } from './identity';

export type PostPageAnalyticsProps = {
  post_slug: string;
  post_locale: PostIdentity['locale'];
  post_title: string;
  post_timestamp: string;
};

export function buildPostPageAnalyticsProps(
  { slug, locale }: PostIdentity,
  { title, createdAt }: { title: string; createdAt: Date },
): PostPageAnalyticsProps {
  return {
    post_slug: slug,
    post_locale: locale,
    post_title: title,
    post_timestamp: `${createdAt.getTime()}`,
  };
}

export function serializePostPageAnalyticsProps(props?: PostPageAnalyticsProps): string {
  return JSON.stringify(props ?? {});
}

export function parsePostPageAnalyticsProps(content: string | null): PostPageAnalyticsProps | undefined {
  if (content === null) return undefined;

  const value: unknown = JSON.parse(content);
  if (
    typeof value === 'object' &&
    value !== null &&
    'post_slug' in value &&
    typeof value.post_slug === 'string' &&
    'post_locale' in value &&
    (value.post_locale === 'ja' || value.post_locale === 'en') &&
    'post_title' in value &&
    typeof value.post_title === 'string' &&
    'post_timestamp' in value &&
    typeof value.post_timestamp === 'string'
  ) {
    const { post_slug, post_locale, post_title, post_timestamp } = value;
    return { post_slug, post_locale, post_title, post_timestamp };
  }

  return undefined;
}
