import Typography from '@mui/material/Typography';
import Box from '@mui/material/Box';
import Stack from '@mui/material/Stack';
import IconButton from '@mui/material/IconButton';
import Chip from '@mui/material/Chip';
import Tooltip from '@mui/material/Tooltip';
import DeleteIcon from '@mui/icons-material/Delete';
import EditOutlinedIcon from '@mui/icons-material/EditOutlined';
import AddPhotoAlternateOutlinedIcon from '@mui/icons-material/AddPhotoAlternateOutlined';
import StorefrontOutlinedIcon from '@mui/icons-material/StorefrontOutlined';
import { ReceiptChip } from './Receipts';
import { ACCOUNT_LABELS, euro } from '../../helper/money';
import { formatDate, formatDateTime } from '../../helper/dateFormat';
import { CATEGORY_LABELS, DIRECTION_STYLE, type TreasuryEntry } from './ledger';

/** One booking: date, what for, from → to, amount, and who entered it. */
const EntryRow = ({ entry, canEdit, onEdit, onDelete, onReceipts }: {
  entry: TreasuryEntry;
  canEdit: boolean;
  onEdit: () => void;
  onDelete: () => void;
  onReceipts: () => void;
}) => {
  const receiptCount = entry.receipts.length;
  const style = DIRECTION_STYLE[entry.direction];
  const account = ACCOUNT_LABELS[entry.account];
  // The team's side of a booking is the account the money went to or came from.
  const [from, to] = entry.direction === 'IN'
    ? [entry.partyName, account]
    : entry.direction === 'OUT'
      ? [account, entry.partyName]
      : [account, entry.toAccount ? ACCOUNT_LABELS[entry.toAccount] : '?'];
  return (
    <Box sx={{ display: 'flex', alignItems: 'center', gap: 2, py: 1.25 }}>
      <Box
        sx={{
          width: 32, height: 32, borderRadius: '50%', flexShrink: 0,
          display: 'flex', alignItems: 'center', justifyContent: 'center',
          bgcolor: style.bg, color: style.color,
        }}
        role="img"
        aria-label={style.label}
      >
        <style.Icon fontSize="small" />
      </Box>
      <Box sx={{ flexGrow: 1, minWidth: 0 }}>
        <Stack direction="row" spacing={1} sx={{ alignItems: 'center', flexWrap: 'wrap', rowGap: 0.5 }}>
          <Typography sx={{ fontWeight: 600, overflowWrap: 'anywhere' }}>{entry.description}</Typography>
          <Chip
            label={`${CATEGORY_LABELS[entry.category]}${entry.feeYear ? ` ${entry.feeYear}` : ''}`}
            size="small"
            variant="outlined"
          />
          {receiptCount > 0 && <ReceiptChip count={receiptCount} onClick={onReceipts} />}
        </Stack>
        <Typography variant="body2" color="text.secondary" sx={{ overflowWrap: 'anywhere' }}>
          {formatDate(entry.date)} · {from} → {to}
          {entry.direction === 'OUT' && entry.directPayment && (
            <Tooltip title="Direkt an den Händler bezahlt">
              <StorefrontOutlinedIcon sx={{ fontSize: '1rem', ml: 0.75, verticalAlign: 'text-bottom' }} aria-label="Direktzahlung" />
            </Tooltip>
          )}
        </Typography>
        <Typography variant="caption" color="text.secondary">
          Gebucht von {entry.recordedByName}
          {entry.updatedByName && entry.updatedAt && (
            <Tooltip title={formatDateTime(entry.updatedAt)}>
              <span> · geändert von {entry.updatedByName}</span>
            </Tooltip>
          )}
        </Typography>
      </Box>
      <Typography
        sx={{ fontWeight: 700, whiteSpace: 'nowrap', fontVariantNumeric: 'tabular-nums', color: style.color }}
      >
        {style.sign}{euro.format(entry.amount)}
      </Typography>
      {canEdit && receiptCount === 0 && (
        <Tooltip title="Beleg hinzufügen">
          <IconButton size="small" onClick={onReceipts} aria-label="Beleg hinzufügen">
            <AddPhotoAlternateOutlinedIcon fontSize="small" />
          </IconButton>
        </Tooltip>
      )}
      {canEdit && (
        <Tooltip title="Buchung bearbeiten">
          <IconButton size="small" onClick={onEdit} aria-label="Buchung bearbeiten">
            <EditOutlinedIcon fontSize="small" />
          </IconButton>
        </Tooltip>
      )}
      {canEdit && (
        <Tooltip title="Buchung löschen">
          <IconButton size="small" onClick={onDelete} aria-label="Buchung löschen">
            <DeleteIcon fontSize="small" />
          </IconButton>
        </Tooltip>
      )}
    </Box>
  );
};

export default EntryRow;
