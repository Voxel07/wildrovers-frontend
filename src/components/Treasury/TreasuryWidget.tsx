import { useState, useEffect, useMemo, use, useCallback } from 'react';
import api, { extractErrorMessage, getErrorStatus } from '../../helper/api';
import Card from '@mui/material/Card';
import CardContent from '@mui/material/CardContent';
import Typography from '@mui/material/Typography';
import Box from '@mui/material/Box';
import Stack from '@mui/material/Stack';
import Button from '@mui/material/Button';
import Tooltip from '@mui/material/Tooltip';
import Collapse from '@mui/material/Collapse';
import Divider from '@mui/material/Divider';
import TextField from '@mui/material/TextField';
import MenuItem from '@mui/material/MenuItem';
import Alert from '@mui/material/Alert';
import Skeleton from '@mui/material/Skeleton';
import AccountBalanceWalletIcon from '@mui/icons-material/AccountBalanceWallet';
import AddCircleOutlineOutlinedIcon from '@mui/icons-material/AddCircleOutlineOutlined';
import useAuth from '../../context/useAuth';
import { AlertsContext } from '../utils/AlertsManager';
import ConfirmDialog from '../utils/ConfirmDialog';
import { ReceiptsDialog } from './Receipts';
import { hasRequiredRole } from '../../helper/converter';
import { ACCOUNT_LABELS, euro, type Account } from '../../helper/money';
import { formatDate } from '../../helper/dateFormat';
import { ACCOUNTS, DIRECTION_STYLE, type Ledger, type TreasuryEntry } from './ledger';
import EntryRow from './EntryRow';
import EntryDialog from './EntryDialog';

const PAGE = 10;
/** Amounts are added in cents so sums never pick up floating point noise. */
const cents = (amount: number) => Math.round(amount * 100);
const formatCents = (value: number) => euro.format(value / 100);

/**
 * Team cash on the bank account and PayPal: balance per account and in total, income and
 * spending per year, and the bookings with who paid or received the money and who entered it.
 * Vorstand and Admin can add, edit and delete bookings. It is the content of the Teamkasse topic
 * and tells visitors and guests that it is for the team.
 */
const TreasuryWidget = () => {
  const { auth, ready } = useAuth();
  const alerts = use(AlertsContext);
  // Who may see the cash box; the backend checks the same.
  const isTeam = hasRequiredRole(auth.roles, 'Frischling');

  const [ledger, setLedger] = useState<Ledger | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [hidden, setHidden] = useState(false);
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
    if (!ready || !isTeam) return;
    api.post('/treasury/seen').catch(() => { /* only the read marker; nothing to show */ });
  }, [ready, isTeam, auth.userId]);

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
    return (
      <Alert severity="info">
        Die Teamkasse ist nur für Teammitglieder sichtbar{auth.isAuthenticated ? '' : ' – bitte melde dich an'}.
      </Alert>
    );
  }

  const balanceOf = (account: Account) => cents(ledger?.accounts.find((a) => a.account === account)?.balance ?? 0);
  const visibleEntries = showAll ? shown : shown.slice(0, PAGE);
  const balanceColor = (value: number) => (value < 0 ? 'error.main' : 'secondary.main');

  return (
    <Card sx={{ boxShadow: 'none', bgcolor: 'transparent' }}>
      <CardContent sx={{ pb: '16px !important' }}>
        {/* Header: always visible, shows the balances */}
        <Box sx={{ display: 'flex', alignItems: 'center', columnGap: 3, rowGap: 1, flexWrap: 'wrap' }}>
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

        <Collapse in={!!ledger} unmountOnExit>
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
          receipts={receiptsEntry.receipts}
          canEdit={ledger.canEdit}
          onClose={() => setReceiptsOf(null)}
          onChanged={load}
        />
      )}

      <ConfirmDialog
        open={!!toDelete}
        title="Buchung löschen?"
        message={toDelete
          ? `${DIRECTION_STYLE[toDelete.direction].label} über ${euro.format(toDelete.amount)} vom ${formatDate(toDelete.date)} („${toDelete.description}“) wird endgültig gelöscht${toDelete.receipts.length ? `, mit ${toDelete.receipts.length === 1 ? 'einem Beleg' : `${toDelete.receipts.length} Belegen`}` : ''}.`
          : ''}
        onConfirm={handleDelete}
        onCancel={() => setToDelete(null)}
      />
    </Card>
  );
};

export default TreasuryWidget;
