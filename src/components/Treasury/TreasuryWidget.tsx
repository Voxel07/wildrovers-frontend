import { useState, useEffect, useMemo, use, useCallback, type KeyboardEvent } from 'react';
import api, { extractErrorMessage, getErrorStatus } from '../../helper/api';

// Mui
import Card from '@mui/material/Card';
import CardContent from '@mui/material/CardContent';
import Typography from '@mui/material/Typography';
import Box from '@mui/material/Box';
import Stack from '@mui/material/Stack';
import Button from '@mui/material/Button';
import IconButton from '@mui/material/IconButton';
import Chip from '@mui/material/Chip';
import Tooltip from '@mui/material/Tooltip';
import Collapse from '@mui/material/Collapse';
import Divider from '@mui/material/Divider';
import TextField from '@mui/material/TextField';
import MenuItem from '@mui/material/MenuItem';
import Autocomplete from '@mui/material/Autocomplete';
import ToggleButton from '@mui/material/ToggleButton';
import ToggleButtonGroup from '@mui/material/ToggleButtonGroup';
import Dialog from '@mui/material/Dialog';
import DialogTitle from '@mui/material/DialogTitle';
import DialogContent from '@mui/material/DialogContent';
import DialogActions from '@mui/material/DialogActions';
import Alert from '@mui/material/Alert';
import Skeleton from '@mui/material/Skeleton';
import AccountBalanceWalletIcon from '@mui/icons-material/AccountBalanceWallet';
import AddCircleOutlineOutlinedIcon from '@mui/icons-material/AddCircleOutlineOutlined';
import DeleteIcon from '@mui/icons-material/Delete';
import EditOutlinedIcon from '@mui/icons-material/EditOutlined';
import ExpandMoreIcon from '@mui/icons-material/ExpandMore';
import ArrowDownwardIcon from '@mui/icons-material/ArrowDownward';
import ArrowUpwardIcon from '@mui/icons-material/ArrowUpward';
import SwapHorizIcon from '@mui/icons-material/SwapHoriz';
import AddPhotoAlternateOutlinedIcon from '@mui/icons-material/AddPhotoAlternateOutlined';
import StorefrontOutlinedIcon from '@mui/icons-material/StorefrontOutlined';
import PersonOutlineIcon from '@mui/icons-material/PersonOutlineOutlined';

// Eigene
import useAuth from '../../context/useAuth';
import { AlertsContext } from '../utils/AlertsManager';
import ConfirmDialog from '../utils/ConfirmDialog';
import { DateField } from '../utils/DateFields';
import { ReceiptChip, ReceiptPicker, ReceiptsDialog, uploadReceipts, type Receipt } from './Receipts';
import { formatDateTime } from '../../helper/dateFormat';

type Direction = 'IN' | 'OUT' | 'TRANSFER';
type Account = 'BANK' | 'PAYPAL';
type Category = 'MEMBER_FEE' | 'DONATION' | 'INVESTMENT' | 'EXPENSE' | 'REFUND' | 'OTHER' | 'TRANSFER';

/** One booking of GET /treasury. */
interface TreasuryEntry {
  id: number;
  direction: Direction;
  /** For a transfer, the account the money left. */
  account: Account;
  /** Transfers only: the account the money went to. */
  toAccount: Account | null;
  amount: number;
  /** ISO date (yyyy-MM-dd) the money moved. */
  date: string;
  category: Category;
  description: string;
  /** Member fees only: the year the fee is for. */
  feeYear: number | null;
  /** Saving this booking marked the member's yearly fee as paid. */
  feeMarked: boolean;
  partyUserId: number | null;
  /** Payer (IN) or recipient (OUT); null for transfers. */
  partyName: string | null;
  /** Spending paid straight to the shop or seller in partyName, not to a person. */
  directPayment: boolean;
  recordedById: number | null;
  recordedByName: string;
  createdAt: number;
  /** When and by whom it was last edited; null when it never was. */
  updatedAt: number | null;
  updatedByName: string | null;
  /** Receipts (Belege), oldest first. */
  receipts: Receipt[];
}

interface Ledger {
  /** Sum over both accounts. */
  balance: number;
  accounts: { account: Account; balance: number }[];
  canEdit: boolean;
  entries: TreasuryEntry[];
}

interface Member {
  id: number;
  userName: string;
  role: string;
}

const ACCOUNTS: Account[] = ['BANK', 'PAYPAL'];
const ACCOUNT_LABELS: Record<Account, string> = {
  BANK: 'Bankkonto',
  PAYPAL: 'PayPal',
};
const otherAccount = (a: Account): Account => (a === 'BANK' ? 'PAYPAL' : 'BANK');

const CATEGORY_LABELS: Record<Category, string> = {
  MEMBER_FEE: 'Mitgliedsbeitrag',
  DONATION: 'Spende',
  INVESTMENT: 'Anschaffung',
  EXPENSE: 'Ausgabe',
  REFUND: 'Erstattung',
  OTHER: 'Sonstiges',
  TRANSFER: 'Umbuchung',
};

const CATEGORIES_BY_DIRECTION: Record<Direction, Category[]> = {
  IN: ['MEMBER_FEE', 'DONATION', 'REFUND', 'OTHER'],
  OUT: ['INVESTMENT', 'EXPENSE', 'REFUND', 'OTHER'],
  TRANSFER: ['TRANSFER'],
};
const DEFAULT_CATEGORY: Record<Direction, Category> = { IN: 'MEMBER_FEE', OUT: 'INVESTMENT', TRANSFER: 'TRANSFER' };

/** Roles that may see the cash box (the backend checks the same). */
const TEAM_ROLES = ['Frischling', 'Mitglied', 'Vorstand', 'Admin'];
const PAGE = 10;
const OPEN_KEY = 'wr-treasury-open';
const ACCOUNT_KEY = 'wr-treasury-account';

const euro = new Intl.NumberFormat('de-DE', { style: 'currency', currency: 'EUR' });
/** Amounts are added in cents so sums never pick up floating point noise. */
const cents = (amount: number) => Math.round(amount * 100);
const formatCents = (value: number) => euro.format(value / 100);

function formatDate(iso: string): string {
  const [y, m, d] = iso.split('-');
  return d && m && y ? `${d}.${m}.${y}` : iso;
}

function todayIso(): string {
  const now = new Date();
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}

/** "12,50", "12.5" or "12" → 12.5; null for anything else. */
function parseAmount(text: string): number | null {
  const normalized = text.trim().replace(/\s|€/g, '').replace(',', '.');
  if (!/^\d{1,7}(\.\d{1,2})?$/.test(normalized)) return null;
  const value = Number(normalized);
  return value > 0 && value <= 1_000_000 ? value : null;
}

/** Account last used in the booking form, so the next booking starts on it. */
function lastAccount(): Account {
  return localStorage.getItem(ACCOUNT_KEY) === 'PAYPAL' ? 'PAYPAL' : 'BANK';
}

interface TreasuryWidgetProps {
  /**
   * Shown as the content of the Teamkasse topic: always expanded, and tells visitors and
   * guests that it is for the team. Otherwise it is a collapsible card that renders nothing
   * for them.
   */
  standalone?: boolean;
}

/**
 * Team cash on the bank account and PayPal: balance per account and in total, income and
 * spending per year, and the bookings with who paid or received the money and who entered it.
 * Vorstand and Admin can add, edit and delete bookings.
 */
const TreasuryWidget = ({ standalone = false }: TreasuryWidgetProps) => {
  const { auth, ready } = useAuth();
  const alerts = use(AlertsContext);
  const isTeam = auth.isAuthenticated && TEAM_ROLES.includes(auth.roles ?? '');

  const [ledger, setLedger] = useState<Ledger | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [hidden, setHidden] = useState(false);
  const [storedOpen, setOpen] = useState(() => localStorage.getItem(OPEN_KEY) === '1');
  const open = standalone || storedOpen;
  const [year, setYear] = useState<string>(String(new Date().getFullYear()));
  const [accountFilter, setAccountFilter] = useState<Account | 'all'>('all');
  const [showAll, setShowAll] = useState(false);
  const [adding, setAdding] = useState(false);
  const [editing, setEditing] = useState<TreasuryEntry | null>(null);
  const [toDelete, setToDelete] = useState<TreasuryEntry | null>(null);
  // Id only: the dialog shows the receipts of the freshly loaded ledger after each change.
  const [receiptsOf, setReceiptsOf] = useState<number | null>(null);
  const receiptsEntry = ledger?.entries.find((e) => e.id === receiptsOf) ?? null;

  const load = useCallback(() => {
    setError(null);
    api.get<Ledger>('/treasury')
      .then((res) => { setLedger(res.data); setHidden(false); })
      .catch((err) => {
        const status = getErrorStatus(err);
        // Not part of the team (any more): the cash box is simply not shown.
        if (status === 401 || status === 403) setHidden(true);
        else setError(extractErrorMessage(err));
      });
  }, []);

  useEffect(() => {
    if (!ready || !isTeam) return;
    load();
  }, [ready, isTeam, auth.userId, load]);

  // Opening the Teamkasse topic marks its bookings as seen (the forum shows it as read again).
  useEffect(() => {
    if (!standalone || !ready || !isTeam) return;
    api.post('/treasury/seen').catch(() => { /* only the read marker; nothing to show */ });
  }, [standalone, ready, isTeam, auth.userId]);

  const toggleOpen = () => {
    if (standalone) return;
    setOpen((prev) => {
      localStorage.setItem(OPEN_KEY, prev ? '0' : '1');
      return !prev;
    });
  };

  const years = useMemo(() => {
    const set = new Set<string>([String(new Date().getFullYear())]);
    ledger?.entries.forEach((e) => set.add(e.date.slice(0, 4)));
    return [...set].sort().reverse();
  }, [ledger]);

  const shown = useMemo(
    () => (ledger?.entries ?? []).filter((e) => (year === 'all' || e.date.startsWith(year))
      && (accountFilter === 'all' || e.account === accountFilter || e.toAccount === accountFilter)),
    [ledger, year, accountFilter],
  );

  // Shops paid directly before, newest first: suggestions for the next direct payment.
  const shops = useMemo(() => [...new Set((ledger?.entries ?? [])
    .filter((e) => e.directPayment && e.partyName)
    .map((e) => e.partyName as string))], [ledger]);

  // Income and spending leave out transfers. The change of a single account counts them.
  const sums = useMemo(() => {
    let income = 0;
    let spending = 0;
    let change = 0;
    for (const e of shown) {
      const c = cents(e.amount);
      if (e.direction === 'IN') { income += c; change += c; }
      else if (e.direction === 'OUT') { spending += c; change -= c; }
      else if (accountFilter !== 'all') change += e.toAccount === accountFilter ? c : -c;
    }
    return { income, spending, change };
  }, [shown, accountFilter]);

  const handleDelete = async () => {
    const entry = toDelete;
    setToDelete(null);
    if (!entry) return;
    try {
      await api.delete(`/treasury/${entry.id}`);
      alerts.current?.showAlert('success', 'Buchung gelöscht');
      load();
    } catch (err) {
      alerts.current?.showAlert('error', extractErrorMessage(err));
    }
  };

  if (!isTeam || hidden) {
    return standalone ? (
      <Alert severity="info">
        Die Teamkasse ist nur für Teammitglieder sichtbar{auth.isAuthenticated ? '' : ' – bitte melde dich an'}.
      </Alert>
    ) : null;
  }

  const balanceOf = (account: Account) => cents(ledger?.accounts?.find((a) => a.account === account)?.balance ?? 0);
  const visibleEntries = showAll ? shown : shown.slice(0, PAGE);
  const balanceColor = (value: number) => (value < 0 ? 'error.main' : 'secondary.main');

  return (
    <Card sx={standalone ? { boxShadow: 'none', bgcolor: 'transparent' } : { mb: 3, border: '1px solid rgba(255, 255, 255, 0.08)' }}>
      <CardContent sx={{ pb: '16px !important' }}>
        {/* Header: always visible, shows the balances */}
        <Box
          {...(standalone ? {} : {
            onClick: toggleOpen,
            role: 'button',
            'aria-expanded': open,
            tabIndex: 0,
            onKeyDown: (e: KeyboardEvent) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); toggleOpen(); } },
          })}
          sx={{ display: 'flex', alignItems: 'center', columnGap: 3, rowGap: 1, cursor: standalone ? 'default' : 'pointer', flexWrap: 'wrap' }}
        >
          <Stack direction="row" spacing={1.5} sx={{ alignItems: 'center', flexGrow: 1 }}>
            <AccountBalanceWalletIcon color="primary" />
            <Typography variant="h6">Teamkasse</Typography>
          </Stack>
          {ledger ? (
            <Stack direction="row" spacing={3} sx={{ alignItems: 'flex-end' }}>
              {ACCOUNTS.map((account) => (
                <Box key={account} sx={{ textAlign: 'right' }}>
                  <Typography variant="caption" color="text.secondary" sx={{ display: 'block', lineHeight: 1.2 }}>
                    {ACCOUNT_LABELS[account]}
                  </Typography>
                  <Typography sx={{ color: balanceColor(balanceOf(account)), fontWeight: 600, fontVariantNumeric: 'tabular-nums' }}>
                    {formatCents(balanceOf(account))}
                  </Typography>
                </Box>
              ))}
              <Box sx={{ textAlign: 'right' }}>
                <Typography variant="caption" color="text.secondary" sx={{ display: 'block', lineHeight: 1.2 }}>
                  Gesamt
                </Typography>
                <Typography
                  variant="h6"
                  sx={{ color: balanceColor(cents(ledger.balance)), lineHeight: 1.3, fontVariantNumeric: 'tabular-nums' }}
                >
                  {formatCents(cents(ledger.balance))}
                </Typography>
              </Box>
            </Stack>
          ) : !error ? (
            <Skeleton width={220} height={40} />
          ) : null}
          {!standalone && (
            <ExpandMoreIcon sx={{ transition: 'transform 0.2s', transform: open ? 'rotate(180deg)' : 'none' }} />
          )}
        </Box>

        {error && (
          <Alert
            severity="error"
            sx={{ mt: 2 }}
            action={<Button color="inherit" size="small" onClick={load}>Erneut versuchen</Button>}
          >
            Teamkasse konnte nicht geladen werden: {error}
          </Alert>
        )}

        <Collapse in={open && !!ledger} unmountOnExit>
          {ledger && (
            <Box sx={{ mt: 2 }}>
              <Divider sx={{ mb: 2 }} />

              {/* Filters, sums and add button */}
              <Stack direction={{ xs: 'column', md: 'row' }} spacing={2} sx={{ alignItems: { md: 'center' }, mb: 2 }}>
                <Stack direction="row" spacing={1.5}>
                  <TextField
                    select
                    size="small"
                    label="Zeitraum"
                    value={year}
                    onChange={(e) => { setYear(e.target.value); setShowAll(false); }}
                    sx={{ minWidth: 120 }}
                  >
                    {years.map((y) => <MenuItem key={y} value={y}>{y}</MenuItem>)}
                    <MenuItem value="all">Alle Jahre</MenuItem>
                  </TextField>
                  <TextField
                    select
                    size="small"
                    label="Konto"
                    value={accountFilter}
                    onChange={(e) => { setAccountFilter(e.target.value as Account | 'all'); setShowAll(false); }}
                    sx={{ minWidth: 140 }}
                  >
                    <MenuItem value="all">Alle Konten</MenuItem>
                    {ACCOUNTS.map((a) => <MenuItem key={a} value={a}>{ACCOUNT_LABELS[a]}</MenuItem>)}
                  </TextField>
                </Stack>
                <Stack direction="row" spacing={3} sx={{ flexGrow: 1 }}>
                  <Box>
                    <Typography variant="caption" color="text.secondary">Einnahmen</Typography>
                    <Typography sx={{ color: 'secondary.main', fontWeight: 600, fontVariantNumeric: 'tabular-nums' }}>
                      {sums.income > 0 ? '+' : ''}{formatCents(sums.income)}
                    </Typography>
                  </Box>
                  <Box>
                    <Typography variant="caption" color="text.secondary">Ausgaben</Typography>
                    <Typography sx={{ color: 'error.main', fontWeight: 600, fontVariantNumeric: 'tabular-nums' }}>
                      {sums.spending > 0 ? '−' : ''}{formatCents(sums.spending)}
                    </Typography>
                  </Box>
                  <Tooltip title={accountFilter === 'all' ? 'Einnahmen minus Ausgaben' : 'Veränderung des Kontos, mit Umbuchungen'}>
                    <Box>
                      <Typography variant="caption" color="text.secondary">Saldo</Typography>
                      <Typography sx={{ fontWeight: 600, fontVariantNumeric: 'tabular-nums' }}>
                        {formatCents(sums.change)}
                      </Typography>
                    </Box>
                  </Tooltip>
                </Stack>
                {ledger.canEdit && (
                  <Button
                    variant="contained"
                    startIcon={<AddCircleOutlineOutlinedIcon />}
                    onClick={() => setAdding(true)}
                  >
                    Buchung hinzufügen
                  </Button>
                )}
              </Stack>

              {/* Bookings */}
              {shown.length === 0 ? (
                <Typography color="text.secondary" sx={{ py: 3, textAlign: 'center' }}>
                  Keine Buchungen {year === 'all' ? 'vorhanden' : `in ${year}`}.
                </Typography>
              ) : (
                <Stack divider={<Divider flexItem />}>
                  {visibleEntries.map((entry) => (
                    <EntryRow
                      key={entry.id}
                      entry={entry}
                      canEdit={ledger.canEdit}
                      onEdit={() => setEditing(entry)}
                      onDelete={() => setToDelete(entry)}
                      onReceipts={() => setReceiptsOf(entry.id)}
                    />
                  ))}
                </Stack>
              )}
              {shown.length > PAGE && (
                <Box sx={{ textAlign: 'center', mt: 1 }}>
                  <Button size="small" onClick={() => setShowAll((v) => !v)}>
                    {showAll ? 'Weniger anzeigen' : `Alle ${shown.length} Buchungen anzeigen`}
                  </Button>
                </Box>
              )}
            </Box>
          )}
        </Collapse>
      </CardContent>

      {editing && (
        <EntryDialog
          entry={editing}
          onClose={() => setEditing(null)}
          onSaved={(entry) => {
            setEditing(null);
            if (year !== 'all') setYear(entry.date.slice(0, 4));
            alerts.current?.showAlert('success', 'Buchung geändert');
            load();
          }}
          recorder={auth.user ?? ''}
          shops={shops}
        />
      )}

      {adding && (
        <EntryDialog
          onClose={() => setAdding(false)}
          onSaved={(entry, receiptErrors) => {
            setAdding(false);
            setYear(entry.date.slice(0, 4));
            if (receiptErrors.length > 0) {
              alerts.current?.showAlert('warning', `Buchung gespeichert, aber ${receiptErrors.length === 1 ? 'ein Beleg' : `${receiptErrors.length} Belege`} konnte${receiptErrors.length === 1 ? '' : 'n'} nicht hochgeladen werden: ${receiptErrors.join('; ')}`);
            } else {
              alerts.current?.showAlert('success', 'Buchung gespeichert');
            }
            load();
          }}
          recorder={auth.user ?? ''}
          shops={shops}
        />
      )}

      {receiptsEntry && ledger && (
        <ReceiptsDialog
          entryId={receiptsEntry.id}
          title={`${receiptsEntry.description} (${euro.format(receiptsEntry.amount)}, ${formatDate(receiptsEntry.date)})`}
          receipts={receiptsEntry.receipts ?? []}
          canEdit={ledger.canEdit}
          onClose={() => setReceiptsOf(null)}
          onChanged={load}
        />
      )}

      <ConfirmDialog
        open={!!toDelete}
        title="Buchung löschen?"
        message={toDelete
          ? `${DIRECTION_STYLE[toDelete.direction]?.label ?? 'Buchung'} über ${euro.format(toDelete.amount)} vom ${formatDate(toDelete.date)} („${toDelete.description}“) wird endgültig gelöscht${toDelete.receipts?.length ? `, mit ${toDelete.receipts.length === 1 ? 'einem Beleg' : `${toDelete.receipts.length} Belegen`}` : ''}.`
          : ''}
        onConfirm={handleDelete}
        onCancel={() => setToDelete(null)}
      />
    </Card>
  );
};

const DIRECTION_STYLE: Record<Direction, { label: string; color: string; bg: string; sign: string; Icon: typeof ArrowDownwardIcon }> = {
  IN: { label: 'Einnahme', color: 'secondary.main', bg: 'rgba(139, 195, 74, 0.15)', sign: '+', Icon: ArrowDownwardIcon },
  OUT: { label: 'Ausgabe', color: 'error.main', bg: 'rgba(244, 67, 54, 0.15)', sign: '−', Icon: ArrowUpwardIcon },
  TRANSFER: { label: 'Umbuchung', color: 'text.secondary', bg: 'rgba(255, 255, 255, 0.08)', sign: '', Icon: SwapHorizIcon },
};

/** One booking: date, what for, from → to, amount, and who entered it. */
const EntryRow = ({ entry, canEdit, onEdit, onDelete, onReceipts }: {
  entry: TreasuryEntry;
  canEdit: boolean;
  onEdit: () => void;
  onDelete: () => void;
  onReceipts: () => void;
}) => {
  const receiptCount = entry.receipts?.length ?? 0;
  const style = DIRECTION_STYLE[entry.direction] ?? DIRECTION_STYLE.OUT;
  const account = ACCOUNT_LABELS[entry.account] ?? entry.account;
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
            label={`${CATEGORY_LABELS[entry.category] ?? entry.category}${entry.feeYear ? ` ${entry.feeYear}` : ''}`}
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

interface EntryDialogProps {
  /** The booking to edit; without it the dialog adds a new one. */
  entry?: TreasuryEntry;
  onClose: () => void;
  /** The booking was saved; `receiptErrors` lists receipts that could not be uploaded. */
  onSaved: (entry: TreasuryEntry, receiptErrors: string[]) => void;
  /** Name of the logged-in Vorstand/Admin, shown as who enters or changes the booking. */
  recorder: string;
  /** Shops paid directly before, offered when a spending goes straight to a shop. */
  shops: string[];
}

/**
 * Form for a new booking, or for changing one. The payer or recipient is a member from the list
 * or any typed name.
 */
const EntryDialog = ({ entry, onClose, onSaved, recorder, shops }: EntryDialogProps) => {
  const editing = !!entry;
  const [direction, setDirection] = useState<Direction>(entry?.direction ?? 'IN');
  const [account, setAccount] = useState<Account>(entry?.account ?? lastAccount);
  const [category, setCategory] = useState<Category>(entry?.category ?? 'MEMBER_FEE');
  const [amount, setAmount] = useState(entry ? String(entry.amount).replace('.', ',') : '');
  const [date, setDate] = useState(entry?.date ?? todayIso());
  const [description, setDescription] = useState(entry?.description ?? `Mitgliedsbeitrag ${new Date().getFullYear()}`);
  // A booking being edited keeps its own description and fee year unless changed by hand.
  const [descriptionTouched, setDescriptionTouched] = useState(editing);
  // Year the member fee is for; follows the date until changed by hand.
  const [feeYear, setFeeYear] = useState(String(entry?.feeYear ?? new Date().getFullYear()));
  const [feeYearTouched, setFeeYearTouched] = useState(editing);
  // The linked member stays linked even when no longer in the list (e.g. a former member).
  const [party, setParty] = useState<Member | string | null>(() => {
    if (!entry || entry.direction === 'TRANSFER') return null;
    if (entry.partyUserId != null) return { id: entry.partyUserId, userName: entry.partyName ?? '', role: '' };
    return entry.partyName;
  });
  const [partyText, setPartyText] = useState(entry?.partyName ?? '');
  // Spending only: paid straight to a shop (e.g. where an order was placed) instead of to a person.
  const [direct, setDirect] = useState(entry?.direction === 'OUT' && entry.directPayment);
  const [members, setMembers] = useState<Member[]>([]);
  const [receipts, setReceipts] = useState<File[]>([]);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const transfer = direction === 'TRANSFER';
  const directPayment = direction === 'OUT' && direct;
  const memberFee = direction === 'IN' && category === 'MEMBER_FEE';
  const feeYearValid = /^\d{4}$/.test(feeYear) && Number(feeYear) >= 2000 && Number(feeYear) <= new Date().getFullYear() + 2;

  useEffect(() => {
    api.get<Member[]>('/treasury/members')
      .then((res) => setMembers(res.data))
      .catch(() => setMembers([]));
  }, []);

  // Suggest a description until the user types their own.
  const suggestDescription = (cat: Category, year: string) => {
    if (descriptionTouched) return;
    if (cat === 'MEMBER_FEE') setDescription(`Mitgliedsbeitrag ${year}`);
    else if (cat === 'DONATION') setDescription('Spende');
    else if (cat === 'TRANSFER') setDescription('Umbuchung');
    else setDescription('');
  };

  // The recipient field means something else in each mode, so switching starts it empty.
  const changeRecipient = (next: 'person' | 'shop' | null) => {
    if (!next || (next === 'shop') === direct) return;
    setDirect(next === 'shop');
    setParty(null);
    setPartyText('');
  };

  const changeDirection = (next: Direction | null) => {
    if (!next) return;
    setDirection(next);
    setCategory(DEFAULT_CATEGORY[next]);
    suggestDescription(DEFAULT_CATEGORY[next], feeYear);
  };

  const parsedAmount = parseAmount(amount);
  // A member picked from the list, or the text typed into the field.
  const partyName = !directPayment && typeof party === 'object' && party ? party.userName : partyText.trim();
  const accountLabel = transfer ? 'Von Konto' : direction === 'IN' ? 'Auf welches Konto?' : 'Von welchem Konto?';
  const partyLabel = direction === 'IN' ? 'Von wem kam das Geld?' : 'Wer hat das Geld bekommen?';

  const submit = async () => {
    setError(null);
    if (parsedAmount === null) { setError('Bitte einen gültigen Betrag eingeben, z. B. 25 oder 12,50.'); return; }
    if (!date) { setError('Bitte ein Datum angeben.'); return; }
    if (memberFee && !feeYearValid) { setError('Bitte ein gültiges Beitragsjahr angeben.'); return; }
    if (!description.trim()) { setError('Bitte angeben, wofür das Geld ist.'); return; }
    if (!transfer && !partyName) {
      setError(direction === 'IN' ? 'Bitte angeben, von wem das Geld kam.'
        : directPayment ? 'Bitte angeben, wo bezahlt wurde.' : 'Bitte angeben, wer das Geld bekommen hat.');
      return;
    }

    setSaving(true);
    try {
      const body = {
        direction,
        account,
        toAccount: transfer ? otherAccount(account) : null,
        amount: parsedAmount,
        date,
        category,
        description: description.trim(),
        partyUserId: !transfer && !directPayment && typeof party === 'object' && party ? party.id : null,
        partyName: transfer ? null : partyName,
        directPayment,
        feeYear: memberFee ? Number(feeYear) : null,
      };
      if (entry) {
        const res = await api.put<TreasuryEntry>(`/treasury/${entry.id}`, body);
        onSaved(res.data, []);
        return;
      }
      const res = await api.post<TreasuryEntry>('/treasury', body);
      localStorage.setItem(ACCOUNT_KEY, account);
      // The booking stands on its own; receipts that fail are reported, not rolled back.
      const receiptErrors = receipts.length > 0 ? await uploadReceipts(res.data.id, receipts) : [];
      onSaved(res.data, receiptErrors);
    } catch (err) {
      setError(extractErrorMessage(err));
      setSaving(false);
    }
  };

  return (
    <Dialog open onClose={saving ? undefined : onClose} fullWidth maxWidth="sm">
      <DialogTitle sx={{ fontWeight: 'bold', borderBottom: '1px solid rgba(255,255,255,0.08)', color: 'primary.main' }}>
        {editing ? 'Buchung bearbeiten' : 'Buchung hinzufügen'}
      </DialogTitle>
      <DialogContent sx={{ p: 3 }}>
        <Stack spacing={2.5} sx={{ mt: 1 }}>
          <ToggleButtonGroup
            exclusive
            fullWidth
            value={direction}
            onChange={(_, v: Direction | null) => changeDirection(v)}
            aria-label="Art der Buchung"
          >
            <ToggleButton value="IN" color="success">
              <ArrowDownwardIcon fontSize="small" sx={{ mr: 1 }} /> Einnahme
            </ToggleButton>
            <ToggleButton value="OUT" color="error">
              <ArrowUpwardIcon fontSize="small" sx={{ mr: 1 }} /> Ausgabe
            </ToggleButton>
            <ToggleButton value="TRANSFER" color="primary">
              <SwapHorizIcon fontSize="small" sx={{ mr: 1 }} /> Umbuchung
            </ToggleButton>
          </ToggleButtonGroup>

          <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2}>
            <TextField
              select
              label={accountLabel}
              value={account}
              onChange={(e) => setAccount(e.target.value as Account)}
              fullWidth
            >
              {ACCOUNTS.map((a) => <MenuItem key={a} value={a}>{ACCOUNT_LABELS[a]}</MenuItem>)}
            </TextField>
            {transfer && (
              <TextField
                label="Auf Konto"
                value={ACCOUNT_LABELS[otherAccount(account)]}
                slotProps={{ htmlInput: { readOnly: true } }}
                helperText="Das andere Konto"
                fullWidth
              />
            )}
          </Stack>

          <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2}>
            <TextField
              label="Betrag (€)"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              slotProps={{ htmlInput: { inputMode: 'decimal' } }}
              error={amount !== '' && parsedAmount === null}
              helperText={amount !== '' && parsedAmount === null ? 'z. B. 25 oder 12,50' : ' '}
              required
              autoFocus
              fullWidth
            />
            <DateField
              label="Datum"
              value={date}
              onChange={(value) => {
                setDate(value);
                if (!feeYearTouched && value) {
                  setFeeYear(value.slice(0, 4));
                  suggestDescription(category, value.slice(0, 4));
                }
              }}
              helperText=" "
              required
              fullWidth
            />
          </Stack>

          {!transfer && (
            <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2}>
              <TextField
                select
                label="Kategorie"
                value={category}
                onChange={(e) => { const c = e.target.value as Category; setCategory(c); suggestDescription(c, feeYear); }}
                fullWidth
              >
                {CATEGORIES_BY_DIRECTION[direction].map((c) => (
                  <MenuItem key={c} value={c}>{CATEGORY_LABELS[c]}</MenuItem>
                ))}
              </TextField>
              {memberFee && (
                <TextField
                  label="Beitragsjahr"
                  value={feeYear}
                  onChange={(e) => {
                    setFeeYear(e.target.value);
                    setFeeYearTouched(true);
                    if (/^\d{4}$/.test(e.target.value)) suggestDescription(category, e.target.value);
                  }}
                  slotProps={{ htmlInput: { inputMode: 'numeric', maxLength: 4 } }}
                  error={!feeYearValid}
                  required
                  fullWidth
                />
              )}
            </Stack>
          )}

          <TextField
            label="Wofür?"
            value={description}
            onChange={(e) => { setDescription(e.target.value); setDescriptionTouched(true); }}
            slotProps={{ htmlInput: { maxLength: 255 } }}
            placeholder={direction === 'IN' ? 'z. B. Mitgliedsbeitrag 2026' : direction === 'OUT' ? 'z. B. Neues Zelt' : 'z. B. PayPal-Guthaben aufs Konto'}
            required
            fullWidth
          />

          {direction === 'OUT' && (
            <ToggleButtonGroup
              exclusive
              fullWidth
              size="small"
              value={direct ? 'shop' : 'person'}
              onChange={(_, v: 'person' | 'shop' | null) => changeRecipient(v)}
              aria-label="Wohin ging das Geld?"
            >
              <ToggleButton value="person">
                <PersonOutlineIcon fontSize="small" sx={{ mr: 1 }} /> An eine Person
              </ToggleButton>
              <ToggleButton value="shop">
                <StorefrontOutlinedIcon fontSize="small" sx={{ mr: 1 }} /> Direkt an Händler
              </ToggleButton>
            </ToggleButtonGroup>
          )}

          {directPayment && (
            <Autocomplete<string, false, false, true>
              freeSolo
              options={shops}
              inputValue={partyText}
              onInputChange={(_, v) => setPartyText(v)}
              renderInput={(params) => (
                <TextField
                  {...params}
                  label="Wo wurde bezahlt?"
                  required
                  helperText="Shop oder Händler, z. B. wo die Bestellung aufgegeben wurde"
                  slotProps={{ ...params.slotProps, htmlInput: { ...params.slotProps.htmlInput, maxLength: 100 } }}
                />
              )}
            />
          )}

          {!transfer && !directPayment && (
            <Autocomplete<Member, false, false, true>
              freeSolo
              options={members}
              value={party}
              onChange={(_, v) => setParty(v)}
              inputValue={partyText}
              onInputChange={(_, v) => setPartyText(v)}
              getOptionLabel={(o) => (typeof o === 'string' ? o : o.userName)}
              isOptionEqualToValue={(o, v) => typeof v === 'object' && o.id === v.id}
              renderOption={(props, o) => {
                const { key, ...rest } = props;
                return (
                  <li key={key} {...rest}>
                    <Box sx={{ display: 'flex', justifyContent: 'space-between', width: '100%' }}>
                      <span>{o.userName}</span>
                      <Typography variant="caption" color="text.secondary">{o.role}</Typography>
                    </Box>
                  </li>
                );
              }}
              renderInput={(params) => (
                <TextField
                  {...params}
                  label={partyLabel}
                  required
                  helperText={direction === 'IN'
                    ? 'Mitglied aus der Liste wählen oder einen Namen eingeben (z. B. Händler)'
                    : 'Mitglied aus der Liste wählen oder einen Namen eingeben'}
                  slotProps={{ ...params.slotProps, htmlInput: { ...params.slotProps.htmlInput, maxLength: 100 } }}
                />
              )}
            />
          )}

          {memberFee && (
            <Alert severity={typeof party === 'object' && party ? 'success' : 'info'} variant="outlined">
              {typeof party === 'object' && party
                ? `Der Mitgliedsbeitrag ${feeYearValid ? feeYear : ''} wird bei ${party.userName} als bezahlt markiert.`
                : 'Wähle das Mitglied aus der Liste, damit sein Beitrag als bezahlt markiert wird.'}
            </Alert>
          )}

          {/* Receipts of an existing booking are managed from its row. */}
          {!editing && <ReceiptPicker files={receipts} onChange={setReceipts} disabled={saving} />}

          {entry ? (
            <Typography variant="body2" color="text.secondary">
              Gebucht von: <strong>{entry.recordedByName}</strong> · Wird geändert von: <strong>{recorder}</strong>
            </Typography>
          ) : (
            <Typography variant="body2" color="text.secondary">
              Gebucht von: <strong>{recorder}</strong>
            </Typography>
          )}

          {error && <Alert severity="error">{error}</Alert>}
        </Stack>
      </DialogContent>
      <DialogActions sx={{ p: 3, borderTop: '1px solid rgba(255,255,255,0.08)' }}>
        <Button onClick={onClose} disabled={saving}>Abbrechen</Button>
        <Button variant="contained" onClick={submit} disabled={saving}>
          {saving ? 'Speichert…' : 'Speichern'}
        </Button>
      </DialogActions>
    </Dialog>
  );
};

export default TreasuryWidget;
