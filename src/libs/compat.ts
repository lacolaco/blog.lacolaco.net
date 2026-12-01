import type { CollectionEntry } from 'astro:content';
import { orderPostChannels } from './post/channel-order';

export function getDate(post: CollectionEntry<'posts' | 'postsEn'>): Date {
  return post.data.created_time;
}

export function getTitle(post: CollectionEntry<'posts' | 'postsEn'>): string {
  return post.data.title;
}

export function getChannels(post: CollectionEntry<'posts' | 'postsEn'>): string[] {
  return orderPostChannels(post.data.channels);
}
