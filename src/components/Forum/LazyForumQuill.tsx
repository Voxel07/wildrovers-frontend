import { lazy, Suspense } from 'react';
import { Box, CircularProgress } from '@mui/material';
import type { ForumQuillProps } from './ForumQuill';

// Quill is only downloaded when an editor is actually shown.
const ForumQuill = lazy(() => import('./ForumQuill'));

export default function LazyForumQuill(props: ForumQuillProps) {
  return (
    <Suspense
      fallback={
        <Box sx={{ display: 'flex', justifyContent: 'center', alignItems: 'center', minHeight: 120 }}>
          <CircularProgress size={24} />
        </Box>
      }
    >
      <ForumQuill {...props} />
    </Suspense>
  );
}
