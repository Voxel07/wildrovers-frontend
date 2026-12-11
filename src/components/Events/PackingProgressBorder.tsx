import Box from '@mui/material/Box';
import { useTheme } from '@mui/material/styles';

interface PackingProgressBorderProps {
  packed: number;
  required: number;
  /** Corner radius of the card it outlines (the theme's MuiCard radius). */
  radius?: number;
}

/**
 * The packing progress of an event drawn as the outline of its card: a faint track all around
 * and, clockwise from the top left, the share of shared items that are packed. Green once
 * everything is packed. Laid over the card's edge; it takes no clicks.
 */
export default function PackingProgressBorder({ packed, required, radius = 12 }: PackingProgressBorderProps) {
  const theme = useTheme();
  const share = required > 0 ? Math.min(100, Math.max(0, (100 * packed) / required)) : 0;
  const done = required > 0 && packed >= required;
  const color = done ? theme.palette.success.main : theme.palette.primary.main;
  const outline = { x: 0, y: 0, width: '100%', height: '100%', rx: radius, ry: radius, fill: 'none', strokeWidth: 3, pathLength: 100 };

  return (
    <Box
      component="svg"
      role="img"
      aria-label={`Packliste: ${packed} von ${required} gemeinsamen Teilen gepackt`}
      sx={{ position: 'absolute', inset: 0, width: '100%', height: '100%', overflow: 'visible', pointerEvents: 'none', zIndex: 1 }}
    >
      <rect {...outline} stroke={color} strokeOpacity={0.18} />
      {share > 0 && (
        <rect
          {...outline}
          stroke={color}
          strokeLinecap="round"
          strokeDasharray={`${share} ${100 - share + 1}`}
          style={{ transition: 'stroke-dasharray 0.6s ease' }}
        />
      )}
    </Box>
  );
}
