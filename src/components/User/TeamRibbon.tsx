import Box from '@mui/material/Box';
import type { SxProps, Theme } from '@mui/material/styles';

/** Same limit as the backend (UserOrm.RIBBON_MAX), counted in characters, not UTF-16 units. */
export const RIBBON_MAX = 15;
/** The theme's secondary green: the banner color when the member picked none. */
export const DEFAULT_RIBBON_COLOR = '#8bc34a';
/** Colors offered on the profile; any other #rrggbb can be picked as well. */
export const RIBBON_COLORS = ['#8bc34a', '#ff9800', '#e53935', '#1e88e5', '#8e24aa', '#fdd835', '#546e7a', '#212121'];

const HEX_COLOR = /^#[0-9a-f]{6}$/i;

/** Number of characters as the backend counts them (code points). */
export const ribbonLength = (text: string) => [...text].length;

/** A stored color if it is #rrggbb, otherwise the default; nothing else ever reaches the CSS. */
export function ribbonColor(color: string | null | undefined): string {
  return color && HEX_COLOR.test(color) ? color : DEFAULT_RIBBON_COLOR;
}

/** Dark text on light banners, white text on dark ones (relative luminance, WCAG). */
export function ribbonTextColor(color: string): string {
  const channel = (offset: number) => {
    const value = parseInt(color.slice(offset, offset + 2), 16) / 255;
    return value <= 0.03928 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
  };
  const luminance = 0.2126 * channel(1) + 0.7152 * channel(3) + 0.0722 * channel(5);
  return luminance > 0.4 ? '#121212' : '#ffffff';
}

interface TeamRibbonProps {
  text: string;
  color?: string | null;
  /** Placed at the top right edge of a card by default; pass `position: 'relative'` for a preview. */
  sx?: SxProps<Theme>;
}

/** The banner at the top right of a team card, with a folded end below. */
export default function TeamRibbon({ text, color, sx }: TeamRibbonProps) {
  const background = ribbonColor(color);
  return (
    <Box
      sx={[
        {
          position: 'absolute',
          top: 15,
          right: -8,
          backgroundColor: background,
          color: ribbonTextColor(background),
          fontWeight: 'bold',
          fontSize: '0.8rem',
          lineHeight: 1.5,
          whiteSpace: 'nowrap',
          py: 0.5,
          px: 2,
          boxShadow: 2,
          zIndex: 10,
          borderTopLeftRadius: 4,
          borderBottomLeftRadius: 4,
          // The fold: the banner color, darkened.
          '&::before': {
            content: '""',
            position: 'absolute',
            top: '100%',
            right: 0,
            width: 0,
            height: 0,
            borderTop: `8px solid ${background}`,
            borderRight: '8px solid transparent',
            filter: 'brightness(0.55)',
          },
        },
        ...(Array.isArray(sx) ? sx : [sx]),
      ]}
    >
      {text}
    </Box>
  );
}
