import type { ReactNode } from 'react';

import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Chip from '@mui/material/Chip';
import Divider from '@mui/material/Divider';
import LinearProgress from '@mui/material/LinearProgress';
import Stack from '@mui/material/Stack';
import Typography from '@mui/material/Typography';

import type { CollectiveOrder } from '../../types';
import {
  formatCents, handoutStatus, isHandedOut, PAYMENT_LABEL, type HandoutStatus, type MemberSummary, type OrderTotals, type PaymentStatus,
} from '../../helper/orderForm';

const PAYMENT_COLOR: Record<PaymentStatus, 'success' | 'warning' | 'default'> = { PAID: 'success', PARTIAL: 'warning', OPEN: 'default' };

const nobody = <Typography variant="body2" color="text.secondary" sx={{ py: 2 }}>Noch hat niemand etwas bestellt.</Typography>;

function Progress({ text, detail, value }: { text: string; detail?: string; value: number }) {
  return (
    <Box sx={{ mt: 1.5, mb: 1 }}>
      <Stack direction="row" sx={{ justifyContent: 'space-between', mb: 0.5, gap: 1, flexWrap: 'wrap' }}>
        <Typography variant="body2">{text}</Typography>
        {detail && <Typography variant="body2" color="text.secondary">{detail}</Typography>}
      </Stack>
      <LinearProgress variant="determinate" color="success" value={value} aria-label={text}
        sx={{ height: 8, borderRadius: 4, backgroundColor: 'rgba(255,255,255,0.05)' }} />
    </Box>
  );
}

interface MemberRowProps {
  name: string;
  lines: string;
  amount: ReactNode;
  status: ReactNode;
  /** The organizer's button; undefined for everyone else. */
  action?: ReactNode;
}

/** One member: amount, status and button in columns; on phones below the name. */
function MemberRow({ name, lines, amount, status, action }: MemberRowProps) {
  return (
    <Box
      sx={{
        py: 1, gap: 1, alignItems: 'center',
        display: { xs: 'flex', sm: 'grid' }, flexWrap: 'wrap',
        gridTemplateColumns: action === undefined ? 'minmax(0, 1fr) 120px 160px' : 'minmax(0, 1fr) 120px 160px 130px',
        '& > :empty': { display: { xs: 'none', sm: 'block' } },
      }}
    >
      <Box sx={{ minWidth: 0, flexBasis: '100%' }}>
        <Typography variant="body2" sx={{ fontWeight: 'bold', overflowWrap: 'anywhere' }}>{name}</Typography>
        <Typography variant="caption" color="text.secondary" component="div" sx={{ overflowWrap: 'anywhere' }}>{lines}</Typography>
      </Box>
      <Box sx={{ textAlign: { sm: 'right' }, typography: 'body2', whiteSpace: 'nowrap' }}>{amount}</Box>
      <Box sx={{ textAlign: { sm: 'center' } }}>{status}</Box>
      {action !== undefined && <Box sx={{ textAlign: 'right', ml: { xs: 'auto', sm: 0 } }}>{action}</Box>}
    </Box>
  );
}

interface TabProps {
  order: CollectiveOrder;
  members: MemberSummary[];
  /** The viewer, marked with "(du)". */
  userId: number | null;
  busy: boolean;
}

const displayName = (member: MemberSummary, userId: number | null) => `${member.userName}${member.userId === userId ? ' (du)' : ''}`;

/** Tab "Zahlungen": who owes what; the organizer marks payments. */
export function OrderPayments({ order, members, userId, busy, totals, onPaid }: TabProps & {
  totals: OrderTotals;
  onPaid: (userId: number, paid: boolean) => void;
}) {
  if (members.length === 0) return nobody;
  const paidMembers = members.filter((m) => m.status === 'PAID').length;
  return (
    <>
      <Progress
        text={`${paidMembers} von ${members.length} bezahlt`}
        detail={totals.total > 0 ? `${formatCents(totals.paid)} von ${formatCents(totals.total)} · offen ${formatCents(totals.open)}` : undefined}
        value={totals.total > 0 ? (totals.paid / totals.total) * 100 : (paidMembers / members.length) * 100}
      />
      <Stack divider={<Divider flexItem />}>
        {members.map((member) => (
          <MemberRow
            key={member.userId}
            name={displayName(member, userId)}
            lines={member.lines.map((line) => `${line.quantity}× ${line.name}`).join(', ')}
            amount={member.total > 0 && (member.status === 'PARTIAL' ? `${formatCents(member.open)} offen` : formatCents(member.total))}
            status={<Chip size="small" label={PAYMENT_LABEL[member.status]} color={PAYMENT_COLOR[member.status]}
              variant={member.status === 'OPEN' ? 'outlined' : 'filled'} />}
            action={order.canManage ? (
              member.status === 'PAID' ? (
                <Button size="small" color="inherit" disabled={busy} onClick={() => onPaid(member.userId, false)}>Zurücksetzen</Button>
              ) : (
                <Button size="small" variant="outlined" color="success" disabled={busy} onClick={() => onPaid(member.userId, true)}>
                  Als bezahlt
                </Button>
              )
            ) : undefined}
          />
        ))}
      </Stack>
    </>
  );
}

function handoutChip(handout: HandoutStatus) {
  if (handout.label) {
    return (
      <Chip size="small" label={handout.label} variant={isHandedOut(handout) ? 'filled' : 'outlined'}
        color={handout.label === 'Erhalten' ? 'success' : 'info'} />
    );
  }
  return <Chip size="small" variant="outlined" label={handout.delivered > 0 ? 'Offen' : 'Nicht geliefert'} />;
}

/** Tab "Ausgabe": who already got their items and who still has to pay; the organizer hands them out. */
export function OrderHandout({ order, members, userId, busy, onHandout }: TabProps & {
  onHandout: (userId: number, handedOut: boolean) => void;
}) {
  if (members.length === 0) return nobody;
  const undelivered = new Set(order.items.filter((item) => !item.deliveredOn).map((item) => item.id));
  const rows = members.map((member) => ({ member, handout: handoutStatus(order, member.userId) }));
  const done = rows.filter(({ handout }) => isHandedOut(handout)).length;
  return (
    <>
      <Progress text={`${done} von ${members.length} ausgegeben`} value={(done / members.length) * 100} />
      <Stack divider={<Divider flexItem />}>
        {rows.map(({ member, handout }) => (
          <MemberRow
            key={member.userId}
            name={displayName(member, userId)}
            lines={member.lines.map((line) => `${line.quantity}× ${line.name}${undelivered.has(line.itemId) ? ' (noch nicht geliefert)' : ''}`).join(', ')}
            amount={member.status !== 'PAID' && (
              <Box component="span" sx={{ color: 'warning.main' }}>
                {member.open > 0 ? `${formatCents(member.open)} offen` : 'Nicht bezahlt'}
              </Box>
            )}
            status={handoutChip(handout)}
            action={order.canManage ? (
              handout.waiting > 0 ? (
                <Button size="small" variant="outlined" color="info" disabled={busy} onClick={() => onHandout(member.userId, true)}>
                  Ausgeben
                </Button>
              ) : handout.handedOut > 0 ? (
                <Button size="small" color="inherit" disabled={busy} onClick={() => onHandout(member.userId, false)}>Zurücknehmen</Button>
              ) : null
            ) : undefined}
          />
        ))}
      </Stack>
    </>
  );
}
