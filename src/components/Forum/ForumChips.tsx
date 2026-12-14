import { cloneElement, useMemo, type ReactElement, type ReactNode } from 'react';
import Stack from '@mui/material/Stack';
import Divider from '@mui/material/Divider';
import Tooltip from '@mui/material/Tooltip';
import Chip, { type ChipProps } from '@mui/material/Chip';
import type { SvgIconProps } from '@mui/material/SvgIcon';

export interface ForumChipItem {
  icon: ReactElement<SvgIconProps>;
  label: ReactNode;
  tooltip?: ReactNode;
  color?: ChipProps['color'];
}

export default function ForumChips({ items, compact }: { items?: ForumChipItem[] | null; compact?: boolean }) {
  const stackDivider = useMemo(() => (
    <Divider orientation="vertical" flexItem sx={{ borderColor: 'rgba(255, 255, 255, 0.08)', my: compact ? 0.25 : 0.75 }} />
  ), [compact]);

  if (!items || items.length === 0) return null;
  return (
    <Stack
      direction="row"
      spacing={0}
      divider={stackDivider}
      sx={{
        border: '1px solid rgba(255, 255, 255, 0.08)',
        borderRadius: '10px',
        overflow: 'hidden',
        bgcolor: 'rgba(255, 255, 255, 0.01)',
        width: 'fit-content',
        // Wraps on narrow screens instead of cutting off the last chips.
        maxWidth: '100%',
        flexWrap: 'wrap'
      }}
    >
      {items.map((item, idx) => (
        <Tooltip key={idx} title={item.tooltip || ''} placement="top">
          <Chip
            icon={compact ? cloneElement(item.icon, { fontSize: 'small' }) : item.icon}
            label={item.label}
            variant="filled"
            size={compact ? 'small' : 'medium'}
            color={item.color || "default"}
            sx={{ border: 'none', borderRadius: 0, bgcolor: 'transparent', height: compact ? 24 : 32 }}
          />
        </Tooltip>
      ))}
    </Stack>
  );
}
