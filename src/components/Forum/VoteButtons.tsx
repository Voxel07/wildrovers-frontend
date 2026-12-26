import { use, useReducer } from 'react';

import IconButton from '@mui/material/IconButton';
import Stack from '@mui/material/Stack';
import Tooltip from '@mui/material/Tooltip';
import Typography from '@mui/material/Typography';
import ThumbUpOutlinedIcon from '@mui/icons-material/ThumbUpOutlined';
import ThumbUpIcon from '@mui/icons-material/ThumbUp';
import ThumbDownOutlinedIcon from '@mui/icons-material/ThumbDownOutlined';
import ThumbDownIcon from '@mui/icons-material/ThumbDown';

import api, { extractErrorMessage, getErrorStatus } from '../../helper/api';
import { formatNumber } from '../../helper/converter';
import useAuth from '../../context/useAuth';
import { AlertsContext } from '../utils/AlertsManager';
import { touchTarget } from './touchTarget';

import { fromServerVote, votingReducer, type Vote, type VoteResponse } from './voteState';


interface VoteButtonsProps {
  /** 'post' or 'answer': which vote endpoint is used. */
  target: 'post' | 'answer';
  id: number;
  likes?: number | null;
  dislikes?: number | null;
  /** The reader's vote; posts and answers both carry it (myVote). */
  myVote?: 'LIKE' | 'DISLIKE' | null;
}

/** Like and dislike buttons with counters, for posts and answers. */
export default function VoteButtons({ target, id, likes = 0, dislikes = 0, myVote }: VoteButtonsProps) {
  const { auth } = useAuth();
  const alertsManagerRef = use(AlertsContext);
  const [state, dispatch] = useReducer(votingReducer, {
    likes: likes ?? 0,
    dislikes: dislikes ?? 0,
    voted: fromServerVote(myVote),
  });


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
        // 429 already raises the global rate-limit warning.
        if (getErrorStatus(err) !== 429) alertsManagerRef.current?.showAlert('error', extractErrorMessage(err));
      });
  };

  return (
    <Stack direction="row" spacing={target === 'post' ? 1 : 0.5} sx={{ alignItems: 'center' }}>
      <Tooltip title={state.voted === 'like' ? 'Gefällt mir entfernen' : 'Gefällt mir'}>
        <IconButton size="small" sx={touchTarget} color={state.voted === 'like' ? 'primary' : 'default'} onClick={() => handleVote('like')}
          aria-pressed={state.voted === 'like'} aria-label="Gefällt mir">
          {state.voted === 'like' ? <ThumbUpIcon fontSize="small" /> : <ThumbUpOutlinedIcon fontSize="small" />}
        </IconButton>
      </Tooltip>
      <Typography variant="body2" sx={{ minWidth: 20 }}>{formatNumber(state.likes)}</Typography>
      <Tooltip title={state.voted === 'dislike' ? 'Gefällt mir nicht entfernen' : 'Gefällt mir nicht'}>
        <IconButton size="small" sx={touchTarget} color={state.voted === 'dislike' ? 'error' : 'default'} onClick={() => handleVote('dislike')}
          aria-pressed={state.voted === 'dislike'} aria-label="Gefällt mir nicht">
          {state.voted === 'dislike' ? <ThumbDownIcon fontSize="small" /> : <ThumbDownOutlinedIcon fontSize="small" />}
        </IconButton>
      </Tooltip>
      <Typography variant="body2" sx={{ minWidth: 20 }}>{formatNumber(state.dislikes)}</Typography>
    </Stack>
  );
}
