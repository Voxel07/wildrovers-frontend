/** Like/dislike state of VoteButtons, kept apart from the component so it can be tested. */

export type Vote = 'like' | 'dislike';

export interface VotingState {
  likes: number;
  dislikes: number;
  voted: Vote | null;
}

export type VotingAction =
  | { type: 'VOTE_OPTIMISTIC'; payload: Vote }
  | { type: 'SYNC'; payload: Partial<VotingState> }
  | { type: 'RESTORE'; payload: VotingState };

/** Answer of the vote endpoints (/forum/post/vote, /forum/answer/vote). */
export interface VoteResponse {
  likes?: number;
  dislikes?: number;
  myVote?: 'LIKE' | 'DISLIKE' | null;
}

/** Server vote ("LIKE" / "DISLIKE" / null) as used in the UI ('like' / 'dislike' / null). */
export const fromServerVote = (myVote: string | null | undefined): Vote | null => (myVote ? (myVote.toLowerCase() as Vote) : null);

/**
 * Optimistic like/dislike state. Clicking the active reaction again removes it, clicking the
 * other one switches it (same rules as the backend).
 */
export function votingReducer(state: VotingState, action: VotingAction): VotingState {
  switch (action.type) {
    case 'VOTE_OPTIMISTIC': {
      const type = action.payload;
      let { likes, dislikes } = state;
      if (state.voted === 'like') likes = Math.max(0, likes - 1);
      if (state.voted === 'dislike') dislikes = Math.max(0, dislikes - 1);
      if (state.voted === type) {
        return { likes, dislikes, voted: null };
      }
      if (type === 'like') likes += 1;
      else dislikes += 1;
      return { likes, dislikes, voted: type };
    }
    case 'SYNC':
      // Server truth: counters and the user's vote after the change.
      return { ...state, ...action.payload };
    case 'RESTORE':
      return action.payload;
    default:
      return state;
  }
}
