import { useEffect, useRef, useState, type ChangeEvent } from 'react';
import api, { extractErrorMessage } from '../../helper/api';

// Mui
import Box from '@mui/material/Box';
import Stack from '@mui/material/Stack';
import Button from '@mui/material/Button';
import IconButton from '@mui/material/IconButton';
import Tooltip from '@mui/material/Tooltip';
import Typography from '@mui/material/Typography';
import Dialog from '@mui/material/Dialog';
import DialogTitle from '@mui/material/DialogTitle';
import DialogContent from '@mui/material/DialogContent';
import DialogActions from '@mui/material/DialogActions';
import Alert from '@mui/material/Alert';
import Chip from '@mui/material/Chip';
import CircularProgress from '@mui/material/CircularProgress';
import Skeleton from '@mui/material/Skeleton';
import AddPhotoAlternateOutlinedIcon from '@mui/icons-material/AddPhotoAlternateOutlined';
import ArrowBackIcon from '@mui/icons-material/ArrowBack';
import DeleteIcon from '@mui/icons-material/Delete';
import OpenInNewIcon from '@mui/icons-material/OpenInNew';
import BrokenImageOutlinedIcon from '@mui/icons-material/BrokenImageOutlined';

// Eigene
import ConfirmDialog from '../utils/ConfirmDialog';
import { formatDate } from '../../helper/dateFormat';

/** A receipt (Beleg) of a booking, as listed by GET /treasury. The image is loaded separately. */
export interface Receipt {
  id: number;
  width: number;
  height: number;
  uploadedByName: string;
  createdAt: number;
}

/** Same limits as the backend (TreasuryResource). */
export const MAX_RECEIPTS = 10;
const MAX_UPLOAD_BYTES = 10 * 1024 * 1024;
const MAX_EDGE = 2560;
/** Formats the backend decodes itself; everything else is converted in the browser first. */
const SERVER_FORMATS = ['image/jpeg', 'image/png', 'image/gif', 'image/bmp'];

/**
 * Makes a picked image uploadable: formats the server cannot read (WebP, HEIC where the browser
 * can decode it, …) and files over 10 MB are drawn on a canvas and sent as JPEG, at most
 * 2560 px on the long edge. Anything the browser cannot decode is sent unchanged and the server
 * answers with a readable error.
 */
async function prepareReceipt(file: File): Promise<File> {
  if (SERVER_FORMATS.includes(file.type) && file.size <= MAX_UPLOAD_BYTES) return file;
  let bitmap: ImageBitmap;
  try {
    bitmap = await createImageBitmap(file);
  } catch {
    return file;
  }
  try {
    const scale = Math.min(1, MAX_EDGE / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(bitmap.width * scale));
    canvas.height = Math.max(1, Math.round(bitmap.height * scale));
    const ctx = canvas.getContext('2d');
    if (!ctx) return file;
    ctx.fillStyle = '#fff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/jpeg', 0.9));
    if (!blob) return file;
    const base = file.name.replace(/\.[^.]*$/, '') || 'beleg';
    return new File([blob], `${base}.jpg`, { type: 'image/jpeg' });
  } finally {
    bitmap.close();
  }
}

/**
 * Image files from a paste event (Ctrl+V of a screenshot or a copied image). Pasted images carry
 * generic names such as "image.png"; they get a name with the time so several stay apart.
 */
function pastedImages(event: ClipboardEvent): File[] {
  const items = Array.from(event.clipboardData?.items ?? []);
  const stamp = Date.now();
  return items
    .filter((item) => item.kind === 'file' && item.type.startsWith('image/'))
    .map((item) => item.getAsFile())
    .filter((file): file is File => file !== null)
    .map((file, index) => {
      const extension = file.type.split('/')[1]?.replace(/[^a-z0-9]/gi, '') || 'png';
      return new File([file], `beleg-${stamp}-${index + 1}.${extension}`, { type: file.type });
    });
}

/**
 * Calls {@code onImages} with images pasted anywhere on the page while {@code enabled}. Pastes
 * without an image (e.g. text into a form field) are left alone.
 */
function usePasteImages(enabled: boolean, onImages: (files: File[]) => void) {
  const handler = useRef(onImages);
  useEffect(() => {
    handler.current = onImages;
  });
  useEffect(() => {
    if (!enabled) return;
    const onPaste = (event: ClipboardEvent) => {
      const files = pastedImages(event);
      if (files.length === 0) return;
      event.preventDefault();
      handler.current(files);
    };
    window.addEventListener('paste', onPaste);
    return () => window.removeEventListener('paste', onPaste);
  }, [enabled]);
}

/** Uploads one receipt to a booking. */
async function uploadReceipt(entryId: number, file: File): Promise<Receipt> {
  const prepared = await prepareReceipt(file);
  const form = new FormData();
  form.append('file', prepared, prepared.name);
  const res = await api.post<Receipt>(`/treasury/${entryId}/receipts`, form, {
    headers: { 'Content-Type': 'multipart/form-data' },
  });
  return res.data;
}

/**
 * Uploads the files one after the other. Returns an error text per file that failed, so the
 * booking is kept and the caller can tell which receipts are missing.
 */
export async function uploadReceipts(entryId: number, files: File[]): Promise<string[]> {
  const errors: string[] = [];
  for (const file of files) {
    try {
      await uploadReceipt(entryId, file);
    } catch (err) {
      errors.push(`${file.name}: ${extractErrorMessage(err)}`);
    }
  }
  return errors;
}

/** Object URL of a receipt image, loaded with the session cookie; revoked on unmount. */
function useReceiptUrl(id: number): { url: string | null; failed: boolean } {
  const [state, setState] = useState<{ id: number; url: string | null; failed: boolean }>({ id, url: null, failed: false });
  useEffect(() => {
    const controller = new AbortController();
    let objectUrl: string | null = null;
    api.get<Blob>(`/treasury/receipts/${id}`, { responseType: 'blob', signal: controller.signal })
      .then((res) => {
        objectUrl = URL.createObjectURL(res.data);
        setState({ id, url: objectUrl, failed: false });
      })
      .catch(() => {
        if (!controller.signal.aborted) setState({ id, url: null, failed: true });
      });
    return () => {
      controller.abort();
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [id]);
  return state.id === id ? { url: state.url, failed: state.failed } : { url: null, failed: false };
}

function ReceiptImage({ receipt, full = false }: { receipt: Receipt; full?: boolean }) {
  const { url, failed } = useReceiptUrl(receipt.id);
  if (failed) {
    return (
      <Stack sx={{ alignItems: 'center', justifyContent: 'center', height: '100%', minHeight: 120, color: 'text.secondary' }}>
        <BrokenImageOutlinedIcon />
        <Typography variant="caption">Beleg konnte nicht geladen werden</Typography>
      </Stack>
    );
  }
  if (!url) {
    return <Skeleton variant="rectangular" sx={{ width: '100%', height: full ? '60vh' : '100%' }} />;
  }
  return (
    <Box
      component="img"
      src={url}
      alt={`Beleg vom ${formatDate(receipt.createdAt)}`}
      sx={full
        ? { display: 'block', maxWidth: '100%', maxHeight: '75vh', mx: 'auto', objectFit: 'contain' }
        : { display: 'block', width: '100%', height: '100%', objectFit: 'contain' }}
    />
  );
}

/** Small chip on a booking row: how many receipts it has. */
export function ReceiptChip({ count, onClick }: { count: number; onClick: () => void }) {
  return (
    <Chip
      icon={<AddPhotoAlternateOutlinedIcon />}
      label={count === 1 ? '1 Beleg' : `${count} Belege`}
      size="small"
      variant="outlined"
      color="primary"
      onClick={onClick}
    />
  );
}

interface ReceiptsDialogProps {
  entryId: number;
  title: string;
  receipts: Receipt[];
  canEdit: boolean;
  onClose: () => void;
  /** A receipt was added or removed; the ledger should be reloaded. */
  onChanged: () => void;
}

/** The receipts of one booking: thumbnails, a large view, and for Vorstand/Admin upload and delete. */
export function ReceiptsDialog({ entryId, title, receipts, canEdit, onClose, onChanged }: ReceiptsDialogProps) {
  const [viewing, setViewing] = useState<Receipt | null>(null);
  const [toDelete, setToDelete] = useState<Receipt | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const input = useRef<HTMLInputElement>(null);
  const room = MAX_RECEIPTS - receipts.length;

  const pick = (event: ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(event.target.files ?? []);
    event.target.value = '';
    void add(files);
  };

  const add = async (files: File[]) => {
    if (files.length === 0) return;
    setError(null);
    if (files.length > room) {
      setError(`Eine Buchung kann höchstens ${MAX_RECEIPTS} Belege haben – es ist noch Platz für ${room}.`);
      return;
    }
    setBusy(true);
    const errors = await uploadReceipts(entryId, files);
    setBusy(false);
    if (errors.length > 0) setError(errors.join('\n'));
    if (errors.length < files.length) onChanged();
  };

  // Ctrl+V pastes a screenshot or copied image as a new receipt.
  usePasteImages(canEdit && !busy && !viewing && !toDelete, (files) => void add(files));

  const remove = async () => {
    const receipt = toDelete;
    setToDelete(null);
    if (!receipt) return;
    setBusy(true);
    setError(null);
    try {
      await api.delete(`/treasury/receipts/${receipt.id}`);
      if (viewing?.id === receipt.id) setViewing(null);
      onChanged();
    } catch (err) {
      setError(extractErrorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog open onClose={busy ? undefined : onClose} fullWidth maxWidth={viewing || receipts.length > 0 ? 'lg' : 'sm'}>
      <DialogTitle sx={{ fontWeight: 'bold', borderBottom: '1px solid rgba(255,255,255,0.08)', color: 'primary.main', overflowWrap: 'anywhere' }}>
        Belege · {title}
      </DialogTitle>
      <DialogContent sx={{ p: 3 }}>
        {viewing ? (
          <Stack spacing={2} sx={{ mt: 1 }}>
            <ReceiptImage receipt={viewing} full />
            <Typography variant="caption" color="text.secondary" sx={{ textAlign: 'center' }}>
              Hochgeladen von {viewing.uploadedByName} am {formatDate(viewing.createdAt)}
            </Typography>
          </Stack>
        ) : (
          <Stack spacing={2} sx={{ mt: 1 }}>
            {receipts.length === 0 ? (
              <Typography color="text.secondary">Zu dieser Buchung gibt es noch keinen Beleg.</Typography>
            ) : (
              // As large as the dialog allows: one receipt takes the full width, several share it.
              <Box sx={{ display: 'grid', gridTemplateColumns: receipts.length === 1 ? '1fr' : 'repeat(auto-fit, minmax(260px, 1fr))', gap: 1.5, alignItems: 'start' }}>
                {receipts.map((receipt) => (
                  <Box key={receipt.id} sx={{ position: 'relative' }}>
                    <Box
                      component="button"
                      type="button"
                      onClick={() => setViewing(receipt)}
                      aria-label="Beleg groß anzeigen"
                      sx={{
                        display: 'block', width: '100%', p: 0, overflow: 'hidden', cursor: 'zoom-in',
                        aspectRatio: receipt.width > 0 && receipt.height > 0 ? `${receipt.width} / ${receipt.height}` : '3 / 4',
                        maxHeight: receipts.length === 1 ? '65vh' : 480,
                        border: '1px solid rgba(255,255,255,0.12)', borderRadius: 1, bgcolor: 'background.default',
                      }}
                    >
                      <ReceiptImage receipt={receipt} />
                    </Box>
                    {canEdit && (
                      <Tooltip title="Beleg löschen">
                        <IconButton
                          size="small"
                          onClick={() => setToDelete(receipt)}
                          disabled={busy}
                          aria-label="Beleg löschen"
                          sx={{ position: 'absolute', top: 4, right: 4, bgcolor: 'rgba(0,0,0,0.6)', '&:hover': { bgcolor: 'rgba(0,0,0,0.8)' } }}
                        >
                          <DeleteIcon fontSize="small" />
                        </IconButton>
                      </Tooltip>
                    )}
                  </Box>
                ))}
              </Box>
            )}
            {canEdit && (
              <Typography variant="caption" color="text.secondary">
                Fotos oder Scans (JPEG, PNG, WebP …) auswählen oder mit Strg+V einfügen, höchstens {MAX_RECEIPTS} Belege pro Buchung.
              </Typography>
            )}
          </Stack>
        )}
        {error && <Alert severity="error" sx={{ mt: 2, whiteSpace: 'pre-line' }}>{error}</Alert>}
      </DialogContent>
      <DialogActions sx={{ p: 3, borderTop: '1px solid rgba(255,255,255,0.08)', flexWrap: 'wrap', gap: 1 }}>
        {viewing ? (
          <>
            <Button startIcon={<ArrowBackIcon />} onClick={() => setViewing(null)} sx={{ mr: 'auto' }}>
              Alle Belege
            </Button>
            <OpenReceiptButton receipt={viewing} />
            {canEdit && (
              <Button color="error" startIcon={<DeleteIcon />} disabled={busy} onClick={() => setToDelete(viewing)}>
                Löschen
              </Button>
            )}
          </>
        ) : (
          canEdit && (
            <>
              <input ref={input} type="file" accept="image/*" multiple hidden onChange={pick} />
              <Button
                variant="outlined"
                startIcon={busy ? <CircularProgress size={16} /> : <AddPhotoAlternateOutlinedIcon />}
                disabled={busy || room <= 0}
                onClick={() => input.current?.click()}
                sx={{ mr: 'auto' }}
              >
                {busy ? 'Lädt hoch…' : 'Beleg hinzufügen'}
              </Button>
            </>
          )
        )}
        <Button onClick={onClose} disabled={busy}>Schließen</Button>
      </DialogActions>

      <ConfirmDialog
        open={!!toDelete}
        title="Beleg löschen?"
        message="Das Bild wird endgültig gelöscht. Die Buchung bleibt erhalten."
        onConfirm={() => void remove()}
        onCancel={() => setToDelete(null)}
      />
    </Dialog>
  );
}

/** Opens the full image in a new tab, e.g. to zoom in or save it. */
function OpenReceiptButton({ receipt }: { receipt: Receipt }) {
  const { url } = useReceiptUrl(receipt.id);
  return (
    <Button
      component="a"
      href={url ?? undefined}
      target="_blank"
      rel="noopener"
      disabled={!url}
      startIcon={<OpenInNewIcon />}
    >
      In neuem Tab öffnen
    </Button>
  );
}

/** Receipts picked in the booking form; uploaded once the booking is saved. */
export function ReceiptPicker({ files, onChange, disabled }: { files: File[]; onChange: (files: File[]) => void; disabled?: boolean }) {
  const input = useRef<HTMLInputElement>(null);
  const [previews, setPreviews] = useState<{ file: File; url: string }[]>([]);

  useEffect(() => {
    const next = files.map((file) => ({ file, url: URL.createObjectURL(file) }));
    setPreviews(next);
    return () => next.forEach((p) => URL.revokeObjectURL(p.url));
  }, [files]);

  const pick = (event: ChangeEvent<HTMLInputElement>) => {
    const picked = Array.from(event.target.files ?? []).filter((f) => f.type.startsWith('image/') || f.type === '');
    event.target.value = '';
    onChange([...files, ...picked].slice(0, MAX_RECEIPTS));
  };

  // Ctrl+V in the booking form adds a screenshot or copied image as a receipt.
  usePasteImages(!disabled && files.length < MAX_RECEIPTS, (pasted) => onChange([...files, ...pasted].slice(0, MAX_RECEIPTS)));

  return (
    <Stack spacing={1}>
      <Stack direction="row" spacing={1} sx={{ alignItems: 'center', flexWrap: 'wrap', rowGap: 1 }}>
        <input ref={input} type="file" accept="image/*" multiple hidden onChange={pick} />
        <Button
          variant="outlined"
          size="small"
          startIcon={<AddPhotoAlternateOutlinedIcon />}
          onClick={() => input.current?.click()}
          disabled={disabled || files.length >= MAX_RECEIPTS}
        >
          Beleg hinzufügen
        </Button>
        <Typography variant="caption" color="text.secondary">
          Optional: Foto oder Scan des Kassenbons bzw. der Rechnung – auch mit Strg+V
        </Typography>
      </Stack>
      {previews.length > 0 && (
        <Stack direction="row" spacing={1} sx={{ flexWrap: 'wrap', rowGap: 1 }}>
          {previews.map(({ file, url }, index) => (
            <Box key={url} sx={{ position: 'relative', width: 72, height: 96 }}>
              <Box
                component="img"
                src={url}
                alt={file.name}
                sx={{ width: '100%', height: '100%', objectFit: 'cover', borderRadius: 1, border: '1px solid rgba(255,255,255,0.12)' }}
              />
              <IconButton
                size="small"
                aria-label={`${file.name} entfernen`}
                disabled={disabled}
                onClick={() => onChange(files.filter((_, i) => i !== index))}
                sx={{ position: 'absolute', top: 2, right: 2, p: 0.25, bgcolor: 'rgba(0,0,0,0.6)', '&:hover': { bgcolor: 'rgba(0,0,0,0.8)' } }}
              >
                <DeleteIcon sx={{ fontSize: 16 }} />
              </IconButton>
            </Box>
          ))}
        </Stack>
      )}
    </Stack>
  );
}
