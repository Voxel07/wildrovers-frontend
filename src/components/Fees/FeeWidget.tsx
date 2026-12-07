import { useCallback, useEffect, useMemo, useState, use } from 'react';
import { useNavigate } from 'react-router-dom';
import api, { apiUrl, extractErrorMessage, getErrorStatus } from '../../helper/api';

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
import Divider from '@mui/material/Divider';
import Avatar from '@mui/material/Avatar';
import TextField from '@mui/material/TextField';
import MenuItem from '@mui/material/MenuItem';
import ToggleButton from '@mui/material/ToggleButton';
import ToggleButtonGroup from '@mui/material/ToggleButtonGroup';
import LinearProgress from '@mui/material/LinearProgress';
import Dialog from '@mui/material/Dialog';
import DialogTitle from '@mui/material/DialogTitle';
import DialogContent from '@mui/material/DialogContent';
import DialogActions from '@mui/material/DialogActions';
import Alert from '@mui/material/Alert';
import Skeleton from '@mui/material/Skeleton';
import WorkspacePremiumIcon from '@mui/icons-material/WorkspacePremium';
import EditOutlinedIcon from '@mui/icons-material/EditOutlined';
import CheckCircleOutlineIcon from '@mui/icons-material/CheckCircleOutlined';
import AddCircleOutlineOutlinedIcon from '@mui/icons-material/AddCircleOutlineOutlined';

// Eigene
import { AlertsContext } from '../utils/AlertsManager';

type Account = 'BANK' | 'PAYPAL';
type Status = 'PAID' | 'PENDING' | 'REJECTED' | 'OPEN';

/** One member on the list (GET /fees/for-post/{postId}). Report details only for the board and oneself. */
interface MemberFee {
  userId: number;
  userName: string;
  role: string;
  photoUrl: string | null;
  me: boolean;
  status: Status;
  /** When the fee was marked as paid (epoch ms); null for old marks. */
  paidAt: number | null;
  markedByName: string | null;
  /** When the member reported the payment (epoch ms). */
  claimedAt: number | null;
  /** ISO date the member says they paid. */
  paidOn: string | null;
  account: Account | null;
  note: string | null;
  rejectReason: string | null;
  decidedByName: string | null;
}

interface RoundView {
  id: number;
  year: number;
  amount: number;
  postId: number | null;
  canManage: boolean;
  paid: number;
  pending: number;
  total: number;
  mine: MemberFee | null;
  /** Why the viewer is not on the list (Frischling, or the year they became a member). */
  exempt: string | null;
  members: MemberFee[];
}

/** Answer of GET /fees/topic. */
export interface FeesTopicInfo {
  exists: boolean;
  topicId: number | null;
  topic: string | null;
  categoryName: string | null;
  rounds: { id: number; year: number; amount: number; postId: number | null }[];
}

const ACCOUNT_LABELS: Record<Account, string> = { BANK: 'Bankkonto', PAYPAL: 'PayPal' };
const STATUS: Record<Status, { label: string; color: 'success' | 'warning' | 'error' | 'default' }> = {
  PAID: { label: 'Bezahlt', color: 'success' },
  PENDING: { label: 'Wartet auf Bestätigung', color: 'warning' },
  REJECTED: { label: 'Abgelehnt', color: 'error' },
  OPEN: { label: 'Offen', color: 'default' },
};

const euro = new Intl.NumberFormat('de-DE', { style: 'currency', currency: 'EUR' });
const day = (ms: number) => new Date(ms).toLocaleDateString('de-DE');
/** "2026-03-04" → "4.3.2026", like {@link day}. */
function isoDay(iso: string): string {
  const [y, m, d] = iso.split('-').map(Number);
  return y && m && d ? new Date(y, m - 1, d).toLocaleDateString('de-DE') : iso;
}
function todayIso(): string {
  const now = new Date();
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}
/** "30", "12,50" or "12.5" → number; null for anything else. */
function parseAmount(text: string): number | null {
  const normalized = text.trim().replace(/\s|€/g, '').replace(',', '.');
  if (!/^\d{1,7}(\.\d{1,2})?$/.test(normalized)) return null;
  const value = Number(normalized);
  return value > 0 ? value : null;
}
const amountText = (value: number) => value.toFixed(2).replace('.', ',');

/** What is known about one member's fee, as one line of text. */
function details(m: MemberFee): string {
  switch (m.status) {
    case 'PAID':
      return m.paidAt
        ? `Bestätigt am ${day(m.paidAt)}${m.markedByName ? ` von ${m.markedByName}` : ''}`
        : 'Als bezahlt markiert';
    case 'PENDING':
      return [
        m.claimedAt ? `Gemeldet am ${day(m.claimedAt)}` : 'Gemeldet',
        m.account ? ACCOUNT_LABELS[m.account] : null,
        m.paidOn ? `bezahlt am ${isoDay(m.paidOn)}` : null,
        m.note ? `„${m.note}“` : null,
      ].filter(Boolean).join(' · ');
    case 'REJECTED':
      return `Abgelehnt${m.decidedByName ? ` von ${m.decidedByName}` : ''}${m.rejectReason ? `: ${m.rejectReason}` : ''}`;
    default:
      return 'Noch nicht gemeldet';
  }
}

/**
 * The fee list of one year inside its forum post: who has paid, the viewer's own report, and for
 * Vorstand/Admin the approval of reports. Renders nothing when the post has no fee list or the
 * viewer is not a team member.
 */
export default function FeeWidget({ postId }: { postId: number | string }) {
  const alerts = use(AlertsContext);
  const [round, setRound] = useState<RoundView | null>(null);
  const [state, setState] = useState<'loading' | 'none' | 'ready' | 'error'>('loading');
  const [error, setError] = useState<string | null>(null);
  const [filter, setFilter] = useState<'all' | 'OPEN' | 'PENDING' | 'PAID'>('all');
  const [claiming, setClaiming] = useState(false);
  const [approving, setApproving] = useState<MemberFee | null>(null);
  const [rejecting, setRejecting] = useState<MemberFee | null>(null);
  const [editingAmount, setEditingAmount] = useState(false);

  const load = useCallback(() => {
    api.get<RoundView | ''>(`/fees/for-post/${postId}`)
      .then((res) => {
        if (res.status === 204 || !res.data) { setState('none'); return; }
        setRound(res.data);
        setState('ready');
      })
      .catch((err) => {
        const status = getErrorStatus(err);
        if (status === 401 || status === 403) { setState('none'); return; }
        setError(extractErrorMessage(err));
        setState('error');
      });
  }, [postId]);

  useEffect(() => { load(); }, [load]);

  const shown = useMemo(() => (round?.members ?? []).filter((m) => filter === 'all'
    || m.status === filter || (filter === 'OPEN' && m.status === 'REJECTED')), [round, filter]);

  /** Runs a request that answers with the updated list. */
  const update = async (request: () => Promise<{ data: RoundView }>, success: string) => {
    try {
      const res = await request();
      setRound(res.data);
      alerts.current?.showAlert('success', success);
      return true;
    } catch (err) {
      alerts.current?.showAlert('error', extractErrorMessage(err));
      if (getErrorStatus(err) === 409) load();
      return false;
    }
  };

  if (state === 'none') return null;
  if (state === 'loading') return <Skeleton variant="rounded" height={160} sx={{ mb: 4 }} />;
  if (state === 'error' || !round) {
    return (
      <Alert severity="error" sx={{ mb: 4 }} action={<Button color="inherit" size="small" onClick={load}>Erneut versuchen</Button>}>
        Beitragsliste konnte nicht geladen werden: {error}
      </Alert>
    );
  }

  const mine = round.mine;
  const base = `/fees/rounds/${round.id}`;

  return (
    <Card sx={{ mb: 4, border: '1px solid rgba(255, 255, 255, 0.08)' }}>
      <CardContent>
        {/* Header: year, fee, progress */}
        <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2} sx={{ alignItems: { sm: 'center' }, justifyContent: 'space-between' }}>
          <Stack direction="row" spacing={1.5} sx={{ alignItems: 'center' }}>
            <WorkspacePremiumIcon color="primary" />
            <Typography variant="h6">Mitgliedsbeitrag {round.year}</Typography>
            <Chip label={euro.format(round.amount)} size="small" color="primary" variant="outlined" />
            {round.canManage && (
              <Tooltip title="Betrag ändern">
                <IconButton size="small" onClick={() => setEditingAmount(true)} aria-label="Betrag ändern">
                  <EditOutlinedIcon fontSize="small" />
                </IconButton>
              </Tooltip>
            )}
          </Stack>
          <Box sx={{ minWidth: 220 }}>
            <Typography variant="body2" color="text.secondary">
              {round.paid} von {round.total} bezahlt
              {round.pending > 0 && <> · <Box component="span" sx={{ color: 'warning.main' }}>{round.pending} warten auf Bestätigung</Box></>}
            </Typography>
            <LinearProgress
              variant="determinate"
              value={round.total ? (100 * round.paid) / round.total : 0}
              color="success"
              aria-label="Anteil bezahlt"
              sx={{ mt: 0.5, borderRadius: 2 }}
            />
          </Box>
        </Stack>

        {/* The viewer's own fee */}
        {!mine && round.exempt && (
          <Alert severity="info" sx={{ mt: 2 }}>{round.exempt}</Alert>
        )}
        {mine && (
          <Box sx={{ mt: 2 }}>
            {mine.status === 'PAID' && (
              <Alert severity="success">
                Dein Beitrag {round.year} ist bezahlt. {mine.paidAt ? `Bestätigt am ${day(mine.paidAt)}${mine.markedByName ? ` von ${mine.markedByName}` : ''}.` : ''}
              </Alert>
            )}
            {mine.status === 'OPEN' && (
              <Alert
                severity="info"
                action={<Button color="inherit" variant="outlined" size="small" onClick={() => setClaiming(true)}>Ich habe bezahlt</Button>}
              >
                Du hast deinen Beitrag {round.year} noch nicht als bezahlt gemeldet.
              </Alert>
            )}
            {mine.status === 'PENDING' && (
              <Alert
                severity="warning"
                action={(
                  <Stack direction="row" spacing={1}>
                    <Button color="inherit" size="small" onClick={() => setClaiming(true)}>Ändern</Button>
                    <Button color="inherit" size="small" onClick={() => void update(() => api.delete<RoundView>(`${base}/claim`), 'Meldung zurückgezogen')}>
                      Zurückziehen
                    </Button>
                  </Stack>
                )}
              >
                Deine Zahlung wartet auf die Bestätigung durch den Vorstand. {details(mine)}
              </Alert>
            )}
            {mine.status === 'REJECTED' && (
              <Alert
                severity="error"
                action={<Button color="inherit" variant="outlined" size="small" onClick={() => setClaiming(true)}>Erneut melden</Button>}
              >
                Deine Meldung wurde nicht bestätigt{mine.decidedByName ? ` (${mine.decidedByName})` : ''}{mine.rejectReason ? `: ${mine.rejectReason}` : '.'}
              </Alert>
            )}
          </Box>
        )}

        <Divider sx={{ my: 2 }} />

        {/* Filter */}
        <ToggleButtonGroup
          size="small"
          exclusive
          value={filter}
          onChange={(_, v) => v && setFilter(v)}
          aria-label="Mitglieder filtern"
          sx={{ mb: 1, flexWrap: 'wrap' }}
        >
          <ToggleButton value="all">Alle ({round.total})</ToggleButton>
          <ToggleButton value="PENDING">Zu bestätigen ({round.pending})</ToggleButton>
          <ToggleButton value="OPEN">Offen ({round.members.filter((m) => m.status === 'OPEN' || m.status === 'REJECTED').length})</ToggleButton>
          <ToggleButton value="PAID">Bezahlt ({round.paid})</ToggleButton>
        </ToggleButtonGroup>

        {/* Members */}
        <Stack divider={<Divider flexItem />}>
          {shown.map((m) => (
            <Stack key={m.userId} direction={{ xs: 'column', sm: 'row' }} spacing={{ xs: 1, sm: 2 }} sx={{ py: 1.25, alignItems: { sm: 'center' } }}>
              <Stack direction="row" spacing={1.5} sx={{ alignItems: 'center', flexGrow: 1, minWidth: 0 }}>
                <Avatar src={apiUrl(m.photoUrl)} alt="" sx={{ width: 32, height: 32 }}>{m.userName?.[0]?.toUpperCase()}</Avatar>
                <Box sx={{ minWidth: 0 }}>
                  <Stack direction="row" spacing={1} sx={{ alignItems: 'center', flexWrap: 'wrap', rowGap: 0.5 }}>
                    <Typography sx={{ fontWeight: 600 }}>{m.userName}{m.me ? ' (du)' : ''}</Typography>
                    <Typography variant="caption" color="text.secondary">{m.role}</Typography>
                  </Stack>
                  <Typography variant="body2" color="text.secondary" sx={{ overflowWrap: 'anywhere' }}>{details(m)}</Typography>
                </Box>
              </Stack>
              <Stack direction="row" spacing={1} sx={{ alignItems: 'center', justifyContent: { xs: 'flex-start', sm: 'flex-end' }, flexWrap: 'wrap', rowGap: 1 }}>
                <Chip
                  label={STATUS[m.status].label}
                  color={STATUS[m.status].color}
                  size="small"
                  variant={m.status === 'PAID' ? 'filled' : 'outlined'}
                />
                {round.canManage && m.status === 'PENDING' && (
                  <>
                    <Button size="small" variant="contained" color="success" startIcon={<CheckCircleOutlineIcon />} onClick={() => setApproving(m)}>
                      Bestätigen
                    </Button>
                    <Button size="small" color="error" onClick={() => setRejecting(m)}>Ablehnen</Button>
                  </>
                )}
                {round.canManage && (m.status === 'OPEN' || m.status === 'REJECTED') && (
                  <Button size="small" startIcon={<AddCircleOutlineOutlinedIcon />} onClick={() => setApproving(m)}>
                    Als bezahlt markieren
                  </Button>
                )}
              </Stack>
            </Stack>
          ))}
          {shown.length === 0 && (
            <Typography color="text.secondary" sx={{ py: 2, textAlign: 'center' }}>Niemand in dieser Ansicht.</Typography>
          )}
        </Stack>
        {round.canManage && (
          <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mt: 2 }}>
            Bestätigte Zahlungen werden in der Teamkasse gebucht. Um eine Bestätigung rückgängig zu machen, lösche die Buchung in der Teamkasse.
          </Typography>
        )}
      </CardContent>

      {claiming && mine && (
        <ClaimDialog
          year={round.year}
          amount={round.amount}
          current={mine.status === 'PENDING' ? mine : null}
          onClose={() => setClaiming(false)}
          onSubmit={async (body) => {
            if (await update(() => api.post<RoundView>(`${base}/claim`, body), 'Zahlung gemeldet – der Vorstand bestätigt sie.')) setClaiming(false);
          }}
        />
      )}
      {approving && (
        <ApproveDialog
          year={round.year}
          amount={round.amount}
          member={approving}
          onClose={() => setApproving(null)}
          onSubmit={async (body) => {
            if (await update(() => api.post<RoundView>(`${base}/members/${approving.userId}/approve`, body),
              `Beitrag von ${approving.userName} bestätigt und in der Teamkasse gebucht`)) setApproving(null);
          }}
        />
      )}
      {rejecting && (
        <RejectDialog
          member={rejecting}
          onClose={() => setRejecting(null)}
          onSubmit={async (reason) => {
            if (await update(() => api.post<RoundView>(`${base}/members/${rejecting.userId}/reject`, { reason }),
              `Meldung von ${rejecting.userName} abgelehnt`)) setRejecting(null);
          }}
        />
      )}
      {editingAmount && (
        <AmountDialog
          year={round.year}
          amount={round.amount}
          onClose={() => setEditingAmount(false)}
          onSubmit={async (amount) => {
            if (await update(() => api.put<RoundView>(base, { amount }), 'Betrag geändert')) setEditingAmount(false);
          }}
        />
      )}
    </Card>
  );
}

interface FormDialogProps {
  title: string;
  submitLabel: string;
  onClose: () => void;
  onSubmit: () => Promise<void>;
  canSubmit: boolean;
  children: React.ReactNode;
}

function FormDialog({ title, submitLabel, onClose, onSubmit, canSubmit, children }: FormDialogProps) {
  const [busy, setBusy] = useState(false);
  return (
    <Dialog open onClose={busy ? undefined : onClose} fullWidth maxWidth="xs">
      <Box component="form" onSubmit={async (e: React.FormEvent) => {
        e.preventDefault();
        setBusy(true);
        await onSubmit();
        setBusy(false);
      }}>
        <DialogTitle sx={{ fontWeight: 'bold', color: 'primary.main' }}>{title}</DialogTitle>
        <DialogContent dividers>
          <Stack spacing={2.5}>{children}</Stack>
        </DialogContent>
        <DialogActions>
          <Button onClick={onClose} disabled={busy}>Abbrechen</Button>
          <Button type="submit" variant="contained" disabled={busy || !canSubmit}>{busy ? 'Speichert…' : submitLabel}</Button>
        </DialogActions>
      </Box>
    </Dialog>
  );
}

function AccountField({ value, onChange, label }: { value: Account; onChange: (a: Account) => void; label: string }) {
  return (
    <TextField select label={label} value={value} onChange={(e) => onChange(e.target.value as Account)} fullWidth>
      <MenuItem value="BANK">Bankkonto (Überweisung)</MenuItem>
      <MenuItem value="PAYPAL">PayPal</MenuItem>
    </TextField>
  );
}

function ClaimDialog({ year, amount, current, onClose, onSubmit }: {
  year: number;
  amount: number;
  current: MemberFee | null;
  onClose: () => void;
  onSubmit: (body: { account: Account; paidOn: string; note: string }) => Promise<void>;
}) {
  const [account, setAccount] = useState<Account>(current?.account ?? 'BANK');
  const [paidOn, setPaidOn] = useState(current?.paidOn ?? todayIso());
  const [note, setNote] = useState(current?.note ?? '');
  return (
    <FormDialog
      title={`Beitrag ${year} als bezahlt melden`}
      submitLabel="Melden"
      onClose={onClose}
      onSubmit={() => onSubmit({ account, paidOn, note: note.trim() })}
      canSubmit={!!paidOn && paidOn <= todayIso()}
    >
      <Typography variant="body2" color="text.secondary">
        Melde hier, dass du {euro.format(amount)} bezahlt hast. Der Vorstand prüft den Eingang und bestätigt die Zahlung.
      </Typography>
      <AccountField label="Wohin hast du bezahlt?" value={account} onChange={setAccount} />
      <TextField
        label="Bezahlt am"
        type="date"
        value={paidOn}
        onChange={(e) => setPaidOn(e.target.value)}
        slotProps={{ inputLabel: { shrink: true }, htmlInput: { max: todayIso() } }}
        required
        fullWidth
      />
      <TextField
        label="Notiz (optional)"
        value={note}
        onChange={(e) => setNote(e.target.value)}
        placeholder="z. B. Verwendungszweck, abweichender Kontoinhaber"
        slotProps={{ htmlInput: { maxLength: 255 } }}
        fullWidth
      />
    </FormDialog>
  );
}

function ApproveDialog({ year, amount, member, onClose, onSubmit }: {
  year: number;
  amount: number;
  member: MemberFee;
  onClose: () => void;
  onSubmit: (body: { amount: number; account: Account; date: string }) => Promise<void>;
}) {
  const [amountInput, setAmountInput] = useState(amountText(amount));
  const [account, setAccount] = useState<Account>(member.account ?? 'BANK');
  const [date, setDate] = useState(member.paidOn ?? todayIso());
  const parsed = parseAmount(amountInput);
  return (
    <FormDialog
      title={`Beitrag von ${member.userName} bestätigen`}
      submitLabel="Bestätigen und buchen"
      onClose={onClose}
      onSubmit={() => onSubmit({ amount: parsed ?? amount, account, date })}
      canSubmit={parsed !== null && !!date}
    >
      {member.status === 'PENDING' && (
        <Typography variant="body2" color="text.secondary">Meldung: {details(member)}</Typography>
      )}
      <Stack direction="row" spacing={2}>
        <TextField
          label="Betrag (€)"
          value={amountInput}
          onChange={(e) => setAmountInput(e.target.value)}
          error={parsed === null}
          slotProps={{ htmlInput: { inputMode: 'decimal' } }}
          required
          fullWidth
        />
        <TextField
          label="Eingang am"
          type="date"
          value={date}
          onChange={(e) => setDate(e.target.value)}
          slotProps={{ inputLabel: { shrink: true } }}
          required
          fullWidth
        />
      </Stack>
      <AccountField label="Auf welches Konto?" value={account} onChange={setAccount} />
      <Alert severity="info" variant="outlined">
        Wird in der Teamkasse als Einnahme „Mitgliedsbeitrag {year}“ von {member.userName} gebucht
        und im Profil als bezahlt markiert.
      </Alert>
    </FormDialog>
  );
}

function RejectDialog({ member, onClose, onSubmit }: {
  member: MemberFee;
  onClose: () => void;
  onSubmit: (reason: string) => Promise<void>;
}) {
  const [reason, setReason] = useState('');
  return (
    <FormDialog
      title={`Meldung von ${member.userName} ablehnen`}
      submitLabel="Ablehnen"
      onClose={onClose}
      onSubmit={() => onSubmit(reason.trim())}
      canSubmit={!!reason.trim()}
    >
      <Typography variant="body2" color="text.secondary">Meldung: {details(member)}</Typography>
      <TextField
        label="Grund"
        value={reason}
        onChange={(e) => setReason(e.target.value)}
        placeholder="z. B. Kein Eingang auf dem Konto gefunden"
        slotProps={{ htmlInput: { maxLength: 255 } }}
        required
        autoFocus
        fullWidth
      />
      <Typography variant="caption" color="text.secondary">
        {member.userName} sieht den Grund und kann die Zahlung erneut melden.
      </Typography>
    </FormDialog>
  );
}

function AmountDialog({ year, amount, onClose, onSubmit }: {
  year: number;
  amount: number;
  onClose: () => void;
  onSubmit: (amount: number) => Promise<void>;
}) {
  const [input, setInput] = useState(amountText(amount));
  const parsed = parseAmount(input);
  return (
    <FormDialog
      title={`Beitrag ${year} ändern`}
      submitLabel="Speichern"
      onClose={onClose}
      onSubmit={() => onSubmit(parsed ?? amount)}
      canSubmit={parsed !== null}
    >
      <TextField
        label="Betrag pro Mitglied (€)"
        value={input}
        onChange={(e) => setInput(e.target.value)}
        error={parsed === null}
        slotProps={{ htmlInput: { inputMode: 'decimal' } }}
        autoFocus
        fullWidth
      />
      <Typography variant="caption" color="text.secondary">
        Schon gebuchte Zahlungen behalten ihren Betrag.
      </Typography>
    </FormDialog>
  );
}

/**
 * Shown on the Mitgliedsbeiträge topic: what the topic is for, and for Vorstand/Admin the
 * button that starts a new year (its post with the fee list).
 */
export function FeesTopicIntro({ canManage }: { canManage: boolean }) {
  const navigate = useNavigate();
  const alerts = use(AlertsContext);
  const [info, setInfo] = useState<FeesTopicInfo | null>(null);
  const [open, setOpen] = useState(false);

  useEffect(() => {
    if (!canManage) return;
    api.get<FeesTopicInfo>('/fees/topic').then((res) => setInfo(res.data)).catch(() => setInfo(null));
  }, [canManage]);

  const withPost = new Set((info?.rounds ?? []).filter((r) => r.postId).map((r) => r.year));
  const thisYear = new Date().getFullYear();
  const nextYear = [thisYear, thisYear + 1, thisYear + 2].find((y) => !withPost.has(y));
  const lastAmount = info?.rounds?.[0]?.amount;

  return (
    <Box sx={{ p: 2 }}>
      <Alert
        severity="info"
        icon={<WorkspacePremiumIcon />}
        action={canManage && nextYear ? (
          <Button color="inherit" variant="outlined" size="small" onClick={() => setOpen(true)} sx={{ whiteSpace: 'nowrap' }}>
            Beitragsjahr anlegen
          </Button>
        ) : undefined}
      >
        Jedes Jahr hat hier einen Beitrag mit der Liste aller Mitglieder. Melde dort, wenn du deinen Beitrag bezahlt hast.
      </Alert>
      {open && nextYear && (
        <NewRoundDialog
          years={[thisYear, thisYear + 1, thisYear + 2].filter((y) => !withPost.has(y))}
          defaultYear={nextYear}
          defaultAmount={lastAmount}
          onClose={() => setOpen(false)}
          onCreated={(postId, year) => {
            setOpen(false);
            alerts.current?.showAlert('success', `Beitragsjahr ${year} angelegt`);
            navigate(`/Forum/Post/${postId}`);
          }}
        />
      )}
    </Box>
  );
}

function NewRoundDialog({ years, defaultYear, defaultAmount, onClose, onCreated }: {
  years: number[];
  defaultYear: number;
  defaultAmount?: number;
  onClose: () => void;
  onCreated: (postId: number, year: number) => void;
}) {
  const [year, setYear] = useState(defaultYear);
  const [amount, setAmount] = useState(defaultAmount ? amountText(defaultAmount) : '');
  const [text, setText] = useState('');
  const [error, setError] = useState<string | null>(null);
  const parsed = parseAmount(amount);
  return (
    <FormDialog
      title="Beitragsjahr anlegen"
      submitLabel="Anlegen"
      onClose={onClose}
      canSubmit={parsed !== null}
      onSubmit={async () => {
        setError(null);
        try {
          const res = await api.post<{ postId: number; year: number }>('/fees/rounds', { year, amount: parsed, text });
          onCreated(res.data.postId, res.data.year);
        } catch (err) {
          setError(extractErrorMessage(err));
        }
      }}
    >
      <Stack direction="row" spacing={2}>
        <TextField select label="Jahr" value={year} onChange={(e) => setYear(Number(e.target.value))} fullWidth>
          {years.map((y) => <MenuItem key={y} value={y}>{y}</MenuItem>)}
        </TextField>
        <TextField
          label="Beitrag (€)"
          value={amount}
          onChange={(e) => setAmount(e.target.value)}
          error={amount !== '' && parsed === null}
          slotProps={{ htmlInput: { inputMode: 'decimal' } }}
          required
          autoFocus
          fullWidth
        />
      </Stack>
      <TextField
        label="Text des Beitrags (optional)"
        value={text}
        onChange={(e) => setText(e.target.value)}
        placeholder={'z. B. Bankverbindung, PayPal-Adresse und Frist'}
        multiline
        minRows={3}
        slotProps={{ htmlInput: { maxLength: 2000 } }}
        fullWidth
      />
      <Typography variant="caption" color="text.secondary">
        Es wird ein Beitrag „Mitgliedsbeitrag {year}“ mit der Liste aller Mitglieder erstellt.
      </Typography>
      {error && <Alert severity="error">{error}</Alert>}
    </FormDialog>
  );
}
