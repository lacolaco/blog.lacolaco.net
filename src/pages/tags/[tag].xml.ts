import { createPostFeedRoute } from '../../libs/post/feed-route';

export const { getStaticPaths, GET } = createPostFeedRoute({
  kind: 'tag',
  locale: 'ja',
  mode: 'summary',
});
