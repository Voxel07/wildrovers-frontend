/** Topic list state of a forum category, kept apart from the component so it can be tested. */
import type { ForumCategory, ForumTopic } from '../../types';

export interface CategoryState {
  topics: ForumTopic[];
  category: ForumCategory;
  /** Bumped to load the topics again (after editing a topic). */
  reloadCount: number;
  topicsError: string | null;
}

export type CategoryAction =
  | { type: 'FETCH_SUCCESS'; payload: ForumTopic[] }
  | { type: 'FETCH_ERROR'; payload: string }
  | { type: 'SET_CATEGORY'; payload: ForumCategory }
  | { type: 'REMOVE_TOPIC'; payload: number }
  | { type: 'ADD_TOPIC_OPTIMISTIC'; payload: ForumTopic }
  | { type: 'ADD_TOPIC_SUCCESS'; payload: ForumTopic }
  | { type: 'ADD_TOPIC_FAILURE' }
  | { type: 'RELOAD' };

export const withTopicCount = (category: ForumCategory, delta: number): ForumCategory =>
  ({ ...category, topicCount: Math.max(0, (category.topicCount ?? 0) + delta) });

export function categoryReducer(state: CategoryState, action: CategoryAction): CategoryState {
  switch (action.type) {
    case 'FETCH_SUCCESS':
      return { ...state, topics: action.payload, topicsError: null };
    case 'FETCH_ERROR':
      return { ...state, topicsError: action.payload };
    case 'SET_CATEGORY':
      return { ...state, category: action.payload };
    case 'REMOVE_TOPIC':
      return {
        ...state,
        topics: state.topics.filter(t => t.id !== action.payload),
        category: withTopicCount(state.category, -1),
      };
    case 'ADD_TOPIC_OPTIMISTIC':
      return {
        ...state,
        topics: [...state.topics, action.payload],
        category: withTopicCount(state.category, 1),
      };
    case 'ADD_TOPIC_SUCCESS':
      return { ...state, topics: state.topics.map(t => t.isOptimistic ? action.payload : t) };
    case 'ADD_TOPIC_FAILURE':
      return {
        ...state,
        topics: state.topics.filter(t => !t.isOptimistic),
        category: withTopicCount(state.category, -1),
      };
    case 'RELOAD':
      return { ...state, reloadCount: state.reloadCount + 1 };
    default:
      return state;
  }
}
