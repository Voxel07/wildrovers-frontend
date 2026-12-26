import { useState, type ReactNode } from 'react';
import { format, isValid, parse } from 'date-fns';
import { de } from 'date-fns/locale';
import type { SxProps, Theme } from '@mui/material/styles';
import { LocalizationProvider } from '@mui/x-date-pickers/LocalizationProvider';
import { AdapterDateFns } from '@mui/x-date-pickers/AdapterDateFns';
import { DatePicker } from '@mui/x-date-pickers/DatePicker';
import { DateTimePicker } from '@mui/x-date-pickers/DateTimePicker';
import { deDE } from '@mui/x-date-pickers/locales';

/**
 * Date and date-time inputs in German notation (dd.MM.yyyy, 24-hour HH:mm) for every browser.
 * Native date inputs follow the browser's language instead, so an English browser shows
 * mm/dd/yyyy and AM/PM. Values stay the ISO strings the API uses.
 */
function DateLocalizationProvider({ children }: { children: ReactNode }) {
  return (
    <LocalizationProvider dateAdapter={AdapterDateFns} adapterLocale={de}
      localeText={deDE.components.MuiLocalizationProvider.defaultProps.localeText}>
      {children}
    </LocalizationProvider>
  );
}

interface BaseProps {
  label?: ReactNode;
  required?: boolean;
  disabled?: boolean;
  fullWidth?: boolean;
  size?: 'small' | 'medium';
  helperText?: ReactNode;
  error?: boolean;
  name?: string;
  sx?: SxProps<Theme>;
}

/**
 * Keeps the picker's own value while the user types an incomplete date, and reports only
 * complete dates (as ISO text) or an empty field ('').
 */
function useIsoValue(value: string | null | undefined, pattern: string, onChange: (value: string) => void) {
  const toDate = (iso: string | null | undefined) => {
    if (!iso) return null;
    // Drops seconds the API may add ("2027-03-05T09:30:00").
    const date = parse(iso.slice(0, pattern.replaceAll("'", '').length), pattern, new Date());
    return isValid(date) ? date : null;
  };
  const [local, setLocal] = useState<Date | null>(() => toDate(value));
  const [seen, setSeen] = useState(value ?? '');
  // A new value from outside (reset, prefill) replaces what is shown.
  if ((value ?? '') !== seen) {
    setSeen(value ?? '');
    const fromOutside = toDate(value);
    if (!(local && fromOutside && local.getTime() === fromOutside.getTime())) setLocal(fromOutside);
  }
  const handle = (date: Date | null) => {
    setLocal(date);
    if (date === null) { setSeen(''); onChange(''); }
    else if (isValid(date)) { const iso = format(date, pattern); setSeen(iso); onChange(iso); }
  };
  return [local, handle, toDate] as const;
}

interface DateFieldProps extends BaseProps {
  /** yyyy-MM-dd, or '' / null when empty. */
  value: string | null | undefined;
  /** Gets yyyy-MM-dd, or '' when the field was cleared. */
  onChange: (value: string) => void;
  /** yyyy-MM-dd */
  min?: string;
  /** yyyy-MM-dd */
  max?: string;
}

/** A date in dd.MM.yyyy with a calendar. */
export function DateField({ value, onChange, min, max, label, required, disabled, fullWidth, size,
  helperText, error, name, sx }: DateFieldProps) {
  const [date, handle, toDate] = useIsoValue(value, 'yyyy-MM-dd', onChange);
  return (
    <DateLocalizationProvider><DatePicker
      label={label}
      value={date}
      onChange={handle}
      disabled={disabled}
      minDate={toDate(min) ?? undefined}
      maxDate={toDate(max) ?? undefined}
      format="dd.MM.yyyy"
      slotProps={{
        textField: { required, fullWidth, size, helperText, error, name, sx },
        field: { clearable: true },
      }}
    /></DateLocalizationProvider>
  );
}

interface DateTimeFieldProps extends BaseProps {
  /** yyyy-MM-ddTHH:mm, or '' / null when empty. */
  value: string | null | undefined;
  /** Gets yyyy-MM-ddTHH:mm, or '' when the field was cleared. */
  onChange: (value: string) => void;
  /** yyyy-MM-ddTHH:mm */
  min?: string;
}

/** A date and time in dd.MM.yyyy HH:mm (24 hours) with a calendar and clock. */
export function DateTimeField({ value, onChange, min, label, required, disabled, fullWidth, size,
  helperText, error, name, sx }: DateTimeFieldProps) {
  const [date, handle, toDate] = useIsoValue(value, "yyyy-MM-dd'T'HH:mm", onChange);
  return (
    <DateLocalizationProvider><DateTimePicker
      label={label}
      value={date}
      onChange={handle}
      disabled={disabled}
      minDateTime={toDate(min) ?? undefined}
      ampm={false}
      format="dd.MM.yyyy HH:mm"
      slotProps={{
        textField: { required, fullWidth, size, helperText, error, name, sx },
        field: { clearable: true },
      }}
    /></DateLocalizationProvider>
  );
}
