import Skeleton from '@mui/material/Skeleton';
import Stack from '@mui/material/Stack';

/** Placeholder for the category list while it loads; as wide as its container, never wider. */
export default function CategorySkeleton() {
  return (
    <Stack spacing={1} aria-busy="true" aria-label="Kategorien werden geladen">
      <Skeleton variant="rounded" width="100%" height={64} />
      {Array.from({ length: 5 }, (_, i) => (
        <Skeleton key={i} variant="rectangular" width="100%" height={56} />
      ))}
    </Stack>
  );
}
