import { useState, useEffect } from 'react';
import api, { extractErrorMessage } from '../../helper/api';
import Typography from '@mui/material/Typography';
import Box from '@mui/material/Box';
import Stack from '@mui/material/Stack';
import Button from '@mui/material/Button';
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
import ArrowDownwardIcon from '@mui/icons-material/ArrowDownward';
import ArrowUpwardIcon from '@mui/icons-material/ArrowUpward';
import SwapHorizIcon from '@mui/icons-material/SwapHoriz';
import StorefrontOutlinedIcon from '@mui/icons-material/StorefrontOutlined';
import PersonOutlineIcon from '@mui/icons-material/PersonOutlineOutlined';
import { DateField } from '../utils/DateFields';
import { ReceiptPicker, uploadReceipts } from './Receipts';
import { selectedMember, type Member } from '../../helper/treasuryForm';
import { ACCOUNT_LABELS, parseAmount, type Account } from '../../helper/money';
import { todayIso } from '../../helper/dateFormat';
import { ACCOUNTS, CATEGORIES_BY_DIRECTION, CATEGORY_LABELS, DEFAULT_CATEGORY, otherAccount, type Category, type Direction, type TreasuryEntry } from './ledger';

const ACCOUNT_KEY = 'wr-treasury-account';

/** Account last used in the booking form, so the next booking starts on it. */
function lastAccount(): Account {
  return localStorage.getItem(ACCOUNT_KEY) === 'PAYPAL' ? 'PAYPAL' : 'BANK';
}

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

  const parsedAmount = parseAmount(amount, 1_000_000);
  // The field keeps the picked member while other text is typed over it, so the member counts only
  // as long as the text is still their name.
  const partyMember = !transfer && !directPayment ? selectedMember(party, partyText) : null;
  const partyName = partyMember ? partyMember.userName : partyText.trim();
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
        partyUserId: partyMember ? partyMember.id : null,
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
            <Alert severity={partyMember ? 'success' : 'info'} variant="outlined">
              {partyMember
                ? `Der Mitgliedsbeitrag ${feeYearValid ? feeYear : ''} wird bei ${partyMember.userName} als bezahlt markiert.`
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

export default EntryDialog;
