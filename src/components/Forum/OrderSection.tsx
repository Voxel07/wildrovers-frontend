import { useCallback, useEffect, useState, use } from 'react';
import api, { extractErrorMessage } from '../../helper/api';
import type { CollectiveOrder } from '../../types';

import Box from '@mui/material/Box';
import Alert from '@mui/material/Alert';
import Button from '@mui/material/Button';
import Dialog from '@mui/material/Dialog';
import DialogActions from '@mui/material/DialogActions';
import DialogContent from '@mui/material/DialogContent';
import DialogTitle from '@mui/material/DialogTitle';
import Stack from '@mui/material/Stack';
import useMediaQuery from '@mui/material/useMediaQuery';
import { useTheme } from '@mui/material/styles';

import { AlertsContext } from '../utils/AlertsManager';
import useDiscardGuard from '../../hooks/useDiscardGuard';
import OrderWidget from './OrderWidget';
import OrderItemsEditor from './OrderItemsEditor';
import { createEmptyOrder, toOrderPayload, validateOrder } from '../../helper/orderForm';

interface OrderSectionProps {
  postId: number;
  /** Show the orders (the post's "show polls" toggle). */
  visible: boolean;
  createOpen: boolean;
  onCreateClose: () => void;
}

/**
 * The collective orders of a post and the dialog to add one. Only for signed-in users: the
 * orders list names and payments. Mount it with a key per post and user.
 */
export default function OrderSection({ postId, visible, createOpen, onCreateClose }: OrderSectionProps) {
  const alerts = use(AlertsContext);
  const [orders, setOrders] = useState<CollectiveOrder[]>([]);
  const [form, setForm] = useState(createEmptyOrder);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const fullScreen = useMediaQuery(useTheme().breakpoints.down('sm'));

  const load = useCallback(() => {
    api.get<CollectiveOrder[]>('/forum/order', { params: { post: postId } })
      .then(({ data }) => {
        setOrders(data ?? []);
        setLoadError(null);
      })
      .catch((error) => {
        console.error('Failed to load collective orders', error);
        setLoadError(extractErrorMessage(error));
      });
  }, [postId]);

  useEffect(load, [load]);

  const replace = (order: CollectiveOrder) => setOrders((list) => list.map((o) => (o.id === order.id ? order : o)));

  const closeDialog = () => {
    onCreateClose();
    setForm(createEmptyOrder());
  };
  const [requestClose, confirmation] = useDiscardGuard(createOpen, form, closeDialog);

  const handleCreate = async () => {
    const validationError = validateOrder(form);
    if (validationError) {
      alerts.current?.showAlert('warning', validationError);
      return;
    }
    setSubmitting(true);
    try {
      const { data } = await api.post<CollectiveOrder>('/forum/order/create', toOrderPayload(form), { params: { post: postId } });
      setOrders((list) => [...list, data]);
      alerts.current?.showAlert('success', 'Sammelbestellung angelegt!');
      closeDialog();
    } catch (error) {
      alerts.current?.showAlert('error', extractErrorMessage(error));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <>
      {visible && loadError && (
        <Alert severity="error" sx={{ mb: 4 }} action={<Button color="inherit" size="small" onClick={load}>Erneut versuchen</Button>}>
          Die Sammelbestellungen konnten nicht geladen werden: {loadError}
        </Alert>
      )}
      {visible && orders.length > 0 && (
        <Stack spacing={3} sx={{ mb: 4 }}>
          {orders.map((order) => (
            <Box key={order.id} id={`order-${order.id}`}>
              <OrderWidget
                order={order}
                onChange={replace}
                onDeleted={() => setOrders((list) => list.filter((o) => o.id !== order.id))}
              />
            </Box>
          ))}
        </Stack>
      )}

      <Dialog
        open={createOpen}
        onClose={requestClose}
        maxWidth="sm"
        fullWidth
        fullScreen={fullScreen}
        slotProps={{ paper: { sx: { bgcolor: 'background.paper', backgroundImage: 'none', border: '1px solid rgba(255,255,255,0.08)', borderRadius: { xs: 0, sm: 2 } } } }}
      >
        <DialogTitle sx={{ fontWeight: 'bold', color: 'primary.main' }}>Sammelbestellung anlegen</DialogTitle>
        <DialogContent dividers sx={{ px: { xs: 2, sm: 3 } }}>
          <OrderItemsEditor value={form} onChange={setForm} autoFocus />
        </DialogContent>
        <DialogActions sx={{ p: 2.5 }}>
          <Button onClick={requestClose} color="inherit">Abbrechen</Button>
          <Button onClick={handleCreate} variant="contained" disabled={submitting}>
            {submitting ? 'Wird angelegt...' : 'Anlegen'}
          </Button>
        </DialogActions>
      </Dialog>
      {confirmation}
    </>
  );
}
