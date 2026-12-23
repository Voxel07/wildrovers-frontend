// Unit tests for forum logic that needs no browser: run with `bun test` (bun's built-in runner).
import { describe, expect, test } from 'bun:test';

import { isEmptyHtml } from '../src/helper/forumQuote';
import { breakableSpaces } from '../src/helper/forumHtml';
import { authorName, canManage, hasRequiredRole, isModerator } from '../src/helper/converter';
import { votingReducer, fromServerVote } from '../src/components/Forum/voteState';
import { categoryReducer } from '../src/components/Forum/categoryState';
import type { ForumCategory, ForumTopic } from '../src/types';

describe('authorName', () => {
  test('content of deleted accounts gets a neutral name', () => {
    expect(authorName('Max')).toBe('Max');
    for (const missing of ['deleted', '', null, undefined]) {
      expect(authorName(missing)).toBe('Gelöschtes Mitglied');
    }
  });
});

describe('isEmptyHtml', () => {
  test('empty editor states count as empty', () => {
    expect(isEmptyHtml(null)).toBe(true);
    expect(isEmptyHtml('')).toBe(true);
    expect(isEmptyHtml('<p><br></p>')).toBe(true);
    // Each Enter adds a paragraph; the old string comparison let these through.
    expect(isEmptyHtml('<p><br></p><p><br></p>')).toBe(true);
    expect(isEmptyHtml('<p>&nbsp; </p>')).toBe(true);
  });
  test('text or an image is content', () => {
    expect(isEmptyHtml('<p>Hallo</p>')).toBe(false);
    expect(isEmptyHtml('<p><img src="/forum/img/1/full/a.jpg"></p>')).toBe(false);
  });
});

describe('breakableSpaces', () => {
  test('runs of no-break spaces start with a normal space so text wraps', () => {
    expect(breakableSpaces('a&nbsp;b')).toBe('a b');
    expect(breakableSpaces('a&nbsp;&nbsp;b')).toBe('a &nbsp;b');
    expect(breakableSpaces('a\u00a0\u00a0\u00a0b')).toBe('a &nbsp;&nbsp;b');
  });
});

describe('roles and ownership', () => {
  test('role order', () => {
    expect(hasRequiredRole('Mitglied', 'Frischling')).toBe(true);
    expect(hasRequiredRole('Besucher', 'Mitglied')).toBe(false);
    expect(hasRequiredRole(null, 'Besucher')).toBe(false);
    expect(isModerator('Vorstand')).toBe(true);
    expect(isModerator('Mitglied')).toBe(false);
  });
  test('the creator (by id) and moderators may manage an item', () => {
    expect(canManage({ userId: 7, roles: 'Mitglied' }, 7)).toBe(true);
    expect(canManage({ userId: 7, roles: 'Mitglied' }, 8)).toBe(false);
    expect(canManage({ userId: 7, roles: 'Vorstand' }, 8)).toBe(true);
    // Removed accounts have no creator id; only moderators may manage their content.
    expect(canManage({ userId: 7, roles: 'Mitglied' }, null)).toBe(false);
    expect(canManage({ userId: null, roles: null }, null)).toBe(false);
  });
});

describe('votingReducer', () => {
  const start = { likes: 2, dislikes: 1, voted: null };
  test('like, switch, and remove follow the backend rules', () => {
    const liked = votingReducer(start, { type: 'VOTE_OPTIMISTIC', payload: 'like' });
    expect(liked).toEqual({ likes: 3, dislikes: 1, voted: 'like' });
    const switched = votingReducer(liked, { type: 'VOTE_OPTIMISTIC', payload: 'dislike' });
    expect(switched).toEqual({ likes: 2, dislikes: 2, voted: 'dislike' });
    const removed = votingReducer(switched, { type: 'VOTE_OPTIMISTIC', payload: 'dislike' });
    expect(removed).toEqual({ likes: 2, dislikes: 1, voted: null });
  });
  test('server votes map to UI votes', () => {
    expect(fromServerVote('LIKE')).toBe('like');
    expect(fromServerVote(null)).toBe(null);
  });
});

describe('categoryReducer', () => {
  const category = { id: 1, category: 'Allgemeines', topicCount: 2 } as ForumCategory;
  const topic = (id: number, extra: Partial<ForumTopic> = {}) => ({ id, topic: `T${id}`, ...extra }) as ForumTopic;
  const state = { topics: [topic(1), topic(2)], category, reloadCount: 0, topicsError: null };

  test('an optimistic topic is replaced on success and counted once', () => {
    const added = categoryReducer(state, { type: 'ADD_TOPIC_OPTIMISTIC', payload: topic(-1, { isOptimistic: true }) });
    expect(added.category.topicCount).toBe(3);
    const saved = categoryReducer(added, { type: 'ADD_TOPIC_SUCCESS', payload: topic(3) });
    expect(saved.topics.map(t => t.id)).toEqual([1, 2, 3]);
    expect(saved.category.topicCount).toBe(3);
  });
  test('a failed add is rolled back', () => {
    const added = categoryReducer(state, { type: 'ADD_TOPIC_OPTIMISTIC', payload: topic(-1, { isOptimistic: true }) });
    const failed = categoryReducer(added, { type: 'ADD_TOPIC_FAILURE' });
    expect(failed.topics.map(t => t.id)).toEqual([1, 2]);
    expect(failed.category.topicCount).toBe(2);
  });
  test('removing a topic lowers the count, never below zero', () => {
    const removed = categoryReducer({ ...state, category: { ...category, topicCount: 0 } }, { type: 'REMOVE_TOPIC', payload: 1 });
    expect(removed.topics.map(t => t.id)).toEqual([2]);
    expect(removed.category.topicCount).toBe(0);
  });
});
