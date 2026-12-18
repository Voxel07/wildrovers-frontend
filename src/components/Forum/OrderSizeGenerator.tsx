import { useState } from 'react';

import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Chip from '@mui/material/Chip';
import IconButton from '@mui/material/IconButton';
import InputAdornment from '@mui/material/InputAdornment';
import Stack from '@mui/material/Stack';
import TextField from '@mui/material/TextField';
import Typography from '@mui/material/Typography';
import CloseIcon from '@mui/icons-material/Close';

import { POLL_LINK_MAX_LENGTH, safePollLink } from '../../helper/pollForm';
import {
  ORDER_ITEM_NAME_MAX, parsePrice, parseSizes, SIZE_PRESETS, sizeVariantNames,
} from '../../helper/orderForm';

interface OrderSizeGeneratorProps {
  /** How many items may still be added. */
  remaining: number;
  onGenerate: (items: Array<{ name: string; price: string; link: string }>) => void;
  onClose: () => void;
}

/**
 * Creates one item per size with the same price and link, e.g. "Hose S" … "Hose XL" at 25 €.
 * Small on purpose: name and price in one row, then sizes, presets and the link.
 */
export default function OrderSizeGenerator({ remaining, onGenerate, onClose }: OrderSizeGeneratorProps) {
  const [name, setName] = useState('');
  const [sizesText, setSizesText] = useState(SIZE_PRESETS[0].sizes);
  const [price, setPrice] = useState('');
  const [link, setLink] = useState('');

  const sizes = parseSizes(sizesText);
  const names = name.trim() ? sizeVariantNames(name, sizes) : [];
  const priceInvalid = Number.isNaN(parsePrice(price));
  const linkInvalid = link.trim() !== '' && !safePollLink(link.trim());
  const tooLong = names.some((n) => n.length > ORDER_ITEM_NAME_MAX);
  const tooMany = names.length > remaining;
  const error = priceInvalid ? 'Ungültiger Preis (z. B. 25 oder 12,50)'
    : linkInvalid ? 'Der Link muss mit http:// oder https:// beginnen.'
    : tooLong ? 'Name zu lang'
      : tooMany ? `Höchstens ${remaining} weitere Artikel möglich` : '';
  const canGenerate = names.length > 0 && !error;

  const generate = () => {
    if (!canGenerate) return;
    onGenerate(names.map((n) => ({ name: n, price: price.trim(), link: link.trim() })));
    setName('');
    setLink('');
  };

  return (
    <Box
      sx={{ border: '1px dashed', borderColor: 'divider', borderRadius: 1.5, p: 1.5, pt: 1, mb: 2 }}
      onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); generate(); } }}
    >
      <Stack direction="row" sx={{ alignItems: 'center', justifyContent: 'space-between', mb: 1 }}>
        <Typography variant="caption" color="text.secondary" sx={{ fontWeight: 'bold' }}>
          Artikel in mehreren Größen
        </Typography>
        <IconButton size="small" aria-label="Größen schließen" onClick={onClose} sx={{ mr: -0.5 }}>
          <CloseIcon fontSize="small" />
        </IconButton>
      </Stack>
      <Stack direction="row" spacing={1} sx={{ mb: 1 }}>
        <TextField
          autoFocus
          size="small"
          placeholder="z. B. Hose"
          value={name}
          onChange={(e) => setName(e.target.value)}
          sx={{ flex: 1, minWidth: 0 }}
          slotProps={{ htmlInput: { maxLength: ORDER_ITEM_NAME_MAX, 'aria-label': 'Artikelname für alle Größen' } }}
        />
        <TextField
          size="small"
          placeholder="Preis"
          value={price}
          onChange={(e) => setPrice(e.target.value)}
          error={priceInvalid}
          sx={{ width: 110, flexShrink: 0 }}
          slotProps={{
            htmlInput: { inputMode: 'decimal', 'aria-label': 'Preis pro Stück für alle Größen' },
            input: { endAdornment: <InputAdornment position="end">€</InputAdornment> },
          }}
        />
      </Stack>
      <TextField
        size="small"
        fullWidth
        value={sizesText}
        onChange={(e) => setSizesText(e.target.value)}
        placeholder="S, M, L, XL"
        slotProps={{ htmlInput: { 'aria-label': 'Größen, mit Komma getrennt' } }}
        sx={{ mb: 1 }}
      />
      <TextField
        size="small"
        fullWidth
        type="url"
        value={link}
        onChange={(e) => setLink(e.target.value)}
        placeholder="Link zum Artikel (optional)"
        error={linkInvalid}
        slotProps={{ htmlInput: { maxLength: POLL_LINK_MAX_LENGTH, 'aria-label': 'Link für alle Größen' } }}
      />
      <Stack direction="row" sx={{ alignItems: 'center', flexWrap: 'wrap', gap: 0.75, mt: 1 }}>
        {SIZE_PRESETS.map((preset) => (
          <Chip
            key={preset.label}
            size="small"
            label={preset.label}
            variant={sizesText === preset.sizes ? 'filled' : 'outlined'}
            onClick={() => setSizesText(preset.sizes)}
          />
        ))}
        <Button size="small" variant="contained" disabled={!canGenerate} onClick={generate} sx={{ ml: 'auto' }}>
          {names.length > 0 ? `${names.length} anlegen` : 'Anlegen'}
        </Button>
      </Stack>
      <Typography
        variant="caption"
        color={error ? 'error' : 'text.secondary'}
        sx={{ display: 'block', mt: 0.75, overflowWrap: 'anywhere' }}
      >
        {error || (names.length > 0 ? names.join(' · ') : 'Größen mit Komma oder Leerzeichen trennen.')}
      </Typography>
    </Box>
  );
}
