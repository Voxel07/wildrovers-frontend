import { use, useEffect, useReducer } from 'react';

import IconButton from '@mui/material/IconButton';
import Stack from '@mui/material/Stack';
import Tooltip from '@mui/material/Tooltip';
import Typography from '@mui/material/Typography';
import ThumbUpOutlinedIcon from '@mui/icons-material/ThumbUpOutlined';
import ThumbUpIcon from '@mui/icons-material/ThumbUp';
import ThumbDownOutlinedIcon from '@mui/icons-material/ThumbDownOutlined';
import ThumbDownIcon from '@mui/icons-material/ThumbDown';

import api from '../../helper/api';
import { formatNumber } from '../../helper/converter';
import useAuth from '../../context/useAuth';
import { AlertsContext } from '../utils/AlertsManager';

type Vote = 'like' | 'dislike';

interface VotingState {
  likes: number;
  dislikes: number;
  voted: Vote | null;
}

type VotingAction =
  | { type: 'VOTE_OPTIMISTIC'; payload: Vote }
  | { type: 'SYNC'; payload: Partial<VotingState> }
  | { type: 'RESTORE'; payload: VotingState };

/** Answer of the vote endpoints (/forum/post/vote, /forum/answer/vote, /forum/post/myVote). */
export interface VoteResponse {
  likes?: number;
  dislikes?: number;
  myVote?: 'LIKE' | 'DISLIKE' | null;
}

/** Server vote ("LIKE" / "DISLIKE" / null) as used in the UI ('like' / 'dislike' / null). */
const fromServerVote = (myVote: string | null | undefined): Vote | null => (myVote ? (myVote.toLowerCase() as Vote) : null);

/**
 * Optimistic like/dislike state. Clicking the active reaction again removes it, clicking the
 * other one switches it (same rules as the backend).
 */
function votingReducer(state: VotingState, action: VotingAction): VotingState {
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

interface VoteButtonsProps {
  /** 'post' or 'answer': which vote endpoint is used. */
  target: 'post' | 'answer';
  id: number;
  likes?: number | null;
  dislikes?: number | null;
  /**
   * The reader's vote when already known (answer lists carry it). Undefined: loaded from
   * /forum/post/myVote (posts only).
   */
  myVote?: 'LIKE' | 'DISLIKE' | null;
  size?: 'small' | 'medium';
}

/** Like and dislike buttons with counters, for posts and answers. */
export default function VoteButtons({ target, id, likes = 0, dislikes = 0, myVote, size = 'small' }: VoteButtonsProps) {
  const { auth } = useAuth();
  const alertsManagerRef = use(AlertsContext);
  const [state, dispatch] = useReducer(votingReducer, {
    likes: likes ?? 0,
    dislikes: dislikes ?? 0,
    voted: fromServerVote(myVote),
  });

  // Posts: the user's own vote, so the active button is shown and can be clicked again to remove it.
  useEffect(() => {
    if (myVote !== undefined || target !== 'post' || !auth.user) return;
    let cancelled = false;
    api.get<VoteResponse>('/forum/post/myVote', { params: { post: id } })
      .then(res => {
        if (!cancelled) dispatch({ type: 'SYNC', payload: { voted: fromServerVote(res.data?.myVote) } });
      })
      .catch(err => console.error('Failed to load own vote', err));
    return () => { cancelled = true; };
  }, [auth.user, id, myVote, target]);

  const handleVote = (type: Vote) => {
    if (!auth.user) {
      alertsManagerRef.current?.showAlert('warning', 'Bitte einloggen um abzustimmen');
      return;
    }
    const previous = state;
    dispatch({ type: 'VOTE_OPTIMISTIC', payload: type });
    api.post<VoteResponse>(`/forum/${target}/vote`, null, { params: { [target]: id, type } })
      .then(res => {
        if (res.data) {
          dispatch({
            type: 'SYNC',
            payload: {
              likes: res.data.likes ?? 0,
              dislikes: res.data.dislikes ?? 0,
              voted: fromServerVote(res.data.myVote),
            },
          });
        }
      })
      .catch(err => {
        console.error('Vote error', err);
        dispatch({ type: 'RESTORE', payload: previous });
      });
  };

  const iconSize = size === 'small' ? 'small' : 'medium';
  return (
    <Stack direction="row" spacing={target === 'post' ? 1 : 0.5} sx={{ alignItems: 'center' }}>
      <Tooltip title={state.voted === 'like' ? 'Gefällt mir entfernen' : 'Gefällt mir'}>
        <IconButton size="small" color={state.voted === 'like' ? 'primary' : 'default'} onClick={() => handleVote('like')}
          aria-pressed={state.voted === 'like'} aria-label="Gefällt mir">
          {state.voted === 'like' ? <ThumbUpIcon fontSize={iconSize} /> : <ThumbUpOutlinedIcon fontSize={iconSize} />}
        </IconButton>
      </Tooltip>
      <Typography variant="body2" sx={{ minWidth: 20 }}>{formatNumber(state.likes)}</Typography>
      <Tooltip title={state.voted === 'dislike' ? 'Gefällt mir nicht entfernen' : 'Gefällt mir nicht'}>
        <IconButton size="small" color={state.voted === 'dislike' ? 'error' : 'default'} onClick={() => handleVote('dislike')}
          aria-pressed={state.voted === 'dislike'} aria-label="Gefällt mir nicht">
          {state.voted === 'dislike' ? <ThumbDownIcon fontSize={iconSize} /> : <ThumbDownOutlinedIcon fontSize={iconSize} />}
        </IconButton>
      </Tooltip>
      <Typography variant="body2" sx={{ minWidth: 20 }}>{formatNumber(state.dislikes)}</Typography>
    </Stack>
  );
}
