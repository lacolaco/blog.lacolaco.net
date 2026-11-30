import { createPostFeedRoute } from '../libs/post/feed-route';

export const { GET } = createPostFeedRoute({
  kind: 'all',
  locale: 'ja',
  mode: 'summary',
});
