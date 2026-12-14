import { useEffect, useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';

import TextField from '@mui/material/TextField';
import InputAdornment from '@mui/material/InputAdornment';
import IconButton from '@mui/material/IconButton';
import SearchIcon from '@mui/icons-material/Search';

interface ForumSearchFieldProps {
  initialValue?: string;
  autoFocus?: boolean;
  size?: 'small' | 'medium';
}

/** Search box for the forum; submitting opens /Forum/Suche?q=…. */
export default function ForumSearchField({ initialValue = '', autoFocus = false, size = 'small' }: ForumSearchFieldProps) {
  const navigate = useNavigate();
  const [value, setValue] = useState(initialValue);

  useEffect(() => setValue(initialValue), [initialValue]);

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    const query = value.trim();
    if (query) navigate(`/Forum/Suche?q=${encodeURIComponent(query)}`);
  };

  return (
    <form onSubmit={handleSubmit} role="search">
      <TextField
        fullWidth
        size={size}
        autoFocus={autoFocus}
        placeholder="Forum durchsuchen…"
        value={value}
        onChange={(e) => setValue(e.target.value)}
        slotProps={{
          htmlInput: { maxLength: 100, 'aria-label': 'Forum durchsuchen' },
          input: {
            endAdornment: (
              <InputAdornment position="end">
                <IconButton type="submit" edge="end" aria-label="Suchen" size="small">
                  <SearchIcon />
                </IconButton>
              </InputAdornment>
            ),
          },
        }}
      />
    </form>
  );
}
