import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import ButtonBase from '@mui/material/ButtonBase';
import Stack from '@mui/material/Stack';
import TextField from '@mui/material/TextField';
import Tooltip from '@mui/material/Tooltip';
import Typography from '@mui/material/Typography';
import CheckIcon from '@mui/icons-material/Check';
import ColorizeIcon from '@mui/icons-material/Colorize';

import TeamRibbon, {
  DEFAULT_RIBBON_COLOR, RIBBON_COLORS, RIBBON_MAX, ribbonColor, ribbonLength, ribbonTextColor,
} from '../../components/User/TeamRibbon';

/** A team card corner with the banner, as the Team page shows it. */
export function RibbonPreview({ text, color, placeholder }: { text: string; color: string | null; placeholder?: string }) {
  const shown = text.trim() || placeholder || '';
  return (
    <Box
      aria-label="Vorschau des Banners"
      sx={{
        position: 'relative', width: 220, maxWidth: 'calc(100% - 8px)', height: 56, mt: 1,
        border: '1px solid rgba(255,255,255,0.08)', borderRadius: 2, bgcolor: 'rgba(255,255,255,0.02)',
      }}
    >
      {shown ? (
        <TeamRibbon text={shown} color={color} sx={{ top: 12, opacity: text.trim() ? 1 : 0.6 }} />
      ) : (
        <Typography variant="caption" color="text.secondary" sx={{ position: 'absolute', top: 18, left: 12 }}>
          Kein Banner
        </Typography>
      )}
    </Box>
  );
}

interface ProfileRibbonEditorProps {
  text: string;
  /** #rrggbb, or '' for the default color. */
  color: string;
  onChange: (value: { text?: string; color?: string }) => void;
  /** Shown in the preview while the text is empty (admins: "Admin"). */
  placeholder?: string;
}

/** Text (at most 15 characters) and color of the banner on the member's team card. */
export default function ProfileRibbonEditor({ text, color, onChange, placeholder }: ProfileRibbonEditorProps) {
  const current = ribbonColor(color || null);
  const length = ribbonLength(text);
  const custom = color !== '' && !RIBBON_COLORS.includes(current);

  return (
    <Stack spacing={1.5} sx={{ mt: 1 }}>
      <TextField
        name="ribbon"
        size="small"
        fullWidth
        placeholder={placeholder ? `Leer: „${placeholder}“` : 'z. B. Sani, Sniper, Gründer'}
        value={text}
        // Cut at 15 characters (not UTF-16 units), like the backend counts them.
        onChange={(e) => onChange({ text: [...e.target.value].slice(0, RIBBON_MAX).join('') })}
        helperText={`${length}/${RIBBON_MAX} Zeichen · nur Text, wird auf der Team-Seite angezeigt`}
        slotProps={{ htmlInput: { 'aria-label': 'Text des Banners', autoComplete: 'off' } }}
      />
      <Box>
        <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mb: 0.75 }}>Farbe</Typography>
        <Stack direction="row" sx={{ flexWrap: 'wrap', gap: 1, alignItems: 'center' }}>
          {RIBBON_COLORS.map((swatch) => {
            const selected = swatch === current && !custom;
            return (
              <Tooltip key={swatch} title={swatch === DEFAULT_RIBBON_COLOR ? 'Standard' : swatch}>
                <ButtonBase
                  aria-label={`Farbe ${swatch === DEFAULT_RIBBON_COLOR ? 'Standard' : swatch}`}
                  aria-pressed={selected}
                  onClick={() => onChange({ color: swatch === DEFAULT_RIBBON_COLOR ? '' : swatch })}
                  sx={{
                    width: 28, height: 28, borderRadius: '50%', bgcolor: swatch,
                    border: '2px solid', borderColor: selected ? 'common.white' : 'rgba(255,255,255,0.15)',
                    boxShadow: selected ? '0 0 0 2px rgba(255,152,0,0.6)' : 'none',
                  }}
                >
                  {selected && <CheckIcon sx={{ fontSize: 16, color: ribbonTextColor(swatch) }} />}
                </ButtonBase>
              </Tooltip>
            );
          })}
          <Tooltip title="Eigene Farbe">
            <Button
              component="label"
              size="small"
              variant={custom ? 'contained' : 'outlined'}
              startIcon={<ColorizeIcon />}
              sx={custom ? { bgcolor: current, color: ribbonTextColor(current), '&:hover': { bgcolor: current } } : undefined}
            >
              {custom ? current : 'Eigene'}
              <input
                type="color"
                value={current}
                onChange={(e) => onChange({ color: e.target.value.toLowerCase() })}
                aria-label="Eigene Farbe wählen"
                style={{ position: 'absolute', opacity: 0, width: 1, height: 1, pointerEvents: 'none' }}
              />
            </Button>
          </Tooltip>
        </Stack>
      </Box>
      <RibbonPreview text={text} color={color || null} placeholder={placeholder} />
    </Stack>
  );
}
