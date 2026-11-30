import { describe, expect, it } from 'vitest';
import {
  buildPostPageAnalyticsProps,
  parsePostPageAnalyticsProps,
  serializePostPageAnalyticsProps,
} from './analytics-props';
import { getPostIdentity } from './identity';

describe('記事ページの GA4 属性', () => {
  it('記事の識別子と本文情報から属性を作り、meta の content を往復できる', () => {
    const identity = getPostIdentity({ collection: 'postsEn', data: { slug: 'angular-signals' } });
    const props = buildPostPageAnalyticsProps(identity, {
      title: '「Signals」 & "Angular"',
      createdAt: new Date('2023-11-14T22:13:20.000Z'),
    });

    expect(props).toEqual({
      post_slug: 'angular-signals',
      post_locale: 'en',
      post_title: '「Signals」 & "Angular"',
      post_timestamp: '1700000000000',
    });
    expect(parsePostPageAnalyticsProps(serializePostPageAnalyticsProps(props))).toEqual(props);
  });

  it('記事の属性がない meta は空の JSON を出力し、読み戻すと属性なしになる', () => {
    expect(serializePostPageAnalyticsProps()).toBe('{}');
    expect(parsePostPageAnalyticsProps('{}')).toBeUndefined();
    expect(parsePostPageAnalyticsProps(null)).toBeUndefined();
  });
});
