import { createPostFeedRoute } from '../../libs/post/feed-route';

export const { getStaticPaths, GET } = createPostFeedRoute({
  kind: 'channel',
  locale: 'ja',
  mode: 'summary',
});
