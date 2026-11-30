import type { APIContext } from 'astro';
import { queryAvailablePosts, queryChannels, queryTags } from '../query';
import { urlize } from '../strings';
import { buildPostFeed, type FeedOptions, type FeedScope } from './feed';

type ScopedFeedProps = { scope: Exclude<FeedScope, { kind: 'all' }> };

export function createPostFeedRoute({
  kind,
  locale,
  mode,
}: Pick<FeedOptions, 'locale' | 'mode'> & { kind: FeedScope['kind'] }) {
  return {
    getStaticPaths: () => {
      if (kind === 'all') return [];
      const definitions = kind === 'tag' ? queryTags() : queryChannels();
      return definitions.map(({ name }) => ({
        params: { [kind]: urlize(name) },
        props: { scope: { kind, name } } satisfies ScopedFeedProps,
      }));
    },
    GET: async (context: APIContext<ScopedFeedProps>) => {
      const scope: FeedScope = kind === 'all' ? { kind } : context.props.scope;
      return buildPostFeed(await queryAvailablePosts(), {
        scope,
        locale,
        mode,
        site: context.site?.toString() ?? '',
        origin: context.url.origin,
      });
    },
  };
}
