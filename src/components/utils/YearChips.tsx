import Chip from '@mui/material/Chip';
import Stack from '@mui/material/Stack';

interface YearChipsProps {
  years: number[];
  selected: number;
  onSelect: (year: number) => void;
}

/** The year filter above a timeline; hidden while there is nothing to choose between. */
export default function YearChips({ years, selected, onSelect }: YearChipsProps) {
  if (years.length <= 1) return null;
  return (
    <Stack direction="row" spacing={1.5} sx={{ justifyContent: 'center', mb: 6, flexWrap: 'wrap', gap: 1 }}>
      {years.map(year => (
        <Chip
          key={year}
          label={year}
          clickable
          color={selected === year ? "primary" : "default"}
          variant={selected === year ? "filled" : "outlined"}
          onClick={() => onSelect(year)}
          sx={{
            fontSize: '0.95rem',
            py: 2,
            px: 1.5,
            fontWeight: 'bold',
            transition: 'all 0.2s ease',
            '&:hover': {
              borderColor: 'primary.main',
              bgcolor: selected === year ? 'primary.main' : 'rgba(255, 152, 0, 0.08)'
            }
          }}
        />
      ))}
    </Stack>
  );
}
