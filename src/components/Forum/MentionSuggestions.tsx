import { useEffect, useRef, useState } from 'react';
import type ReactQuill from 'react-quill-new';

import Paper from '@mui/material/Paper';
import MenuList from '@mui/material/MenuList';
import MenuItem from '@mui/material/MenuItem';
import Typography from '@mui/material/Typography';

import api from '../../helper/api';
import { fitsMention, mentionQuery } from '../../helper/mention';

interface Candidate {
  id: number;
  userName: string;
}

interface MentionState {
  /** Index of the "@" in the editor. */
  start: number;
  /** Text typed after the "@". */
  query: string;
  top: number;
  left: number;
}

interface MentionSuggestionsProps {
  quillRef: React.RefObject<ReactQuill | null>;
  /** Changes when ReactQuill creates a new editor instance (its listeners must move along). */
  editorKey: unknown;
}

/** Widest the suggestion list gets (px). */
const POPUP_MAX_WIDTH = 280;

/**
 * Suggests team members while an "@name" is typed in the editor. Arrow keys choose, Enter or
 * Tab inserts, Escape closes. The mentioned member is notified when the text is saved.
 */
export default function MentionSuggestions({ quillRef, editorKey }: MentionSuggestionsProps) {
  const [mention, setMention] = useState<MentionState | null>(null);
  const [candidates, setCandidates] = useState<Candidate[]>([]);
  const [active, setActive] = useState(0);
  // The candidates belong to an earlier query until the next answer arrives. Without this check,
  // Enter right after "@Max Morgen" could still insert "Max Mustermann".
  const items = mention ? candidates.filter((c) => fitsMention(c.userName, mention.query)) : [];
  // Read by the editor listeners, which are registered once per editor.
  const mentionRef = useRef(mention);
  const itemsRef = useRef(items);
  const activeRef = useRef(active);
  mentionRef.current = mention;
  itemsRef.current = items;
  activeRef.current = active;

  const insert = (candidate: Candidate) => {
    const editor = quillRef.current?.getEditor();
    const current = mentionRef.current;
    if (!editor || !current) return;
    editor.deleteText(current.start, current.query.length + 1, 'user');
    editor.insertText(current.start, `@${candidate.userName} `, 'user');
    editor.setSelection(current.start + candidate.userName.length + 2, 0, 'user');
    setMention(null);
  };
  const insertRef = useRef(insert);
  insertRef.current = insert;

  useEffect(() => {
    const editor = quillRef.current?.getEditor();
    if (!editor) return;

    const check = () => {
      const selection = editor.getSelection();
      if (!selection || selection.length > 0) {
        setMention(null);
        return;
      }
      const [, offset] = editor.getLine(selection.index);
      const before = editor.getText(selection.index - offset, offset);
      const query = mentionQuery(before);
      if (query === null) {
        setMention(null);
        return;
      }
      const bounds = editor.getBounds(selection.index);
      const rect = editor.root.getBoundingClientRect();
      setMention({
        start: selection.index - query.length - 1,
        query,
        top: rect.top + (bounds?.bottom ?? 0) + 4,
        // Kept inside the screen: near the right edge of a phone the list would be cut off.
        left: Math.max(8, Math.min(rect.left + (bounds?.left ?? 0), window.innerWidth - POPUP_MAX_WIDTH - 8)),
      });
    };

    // Capture phase: runs before Quill's own key handling, which would otherwise insert a new line.
    const onKeyDown = (event: KeyboardEvent) => {
      const list = itemsRef.current;
      if (!mentionRef.current || list.length === 0) return;
      let handled = true;
      if (event.key === 'ArrowDown') setActive((activeRef.current + 1) % list.length);
      else if (event.key === 'ArrowUp') setActive((activeRef.current - 1 + list.length) % list.length);
      else if (event.key === 'Enter' || event.key === 'Tab') insertRef.current(list[activeRef.current] ?? list[0]);
      else if (event.key === 'Escape') setMention(null);
      else handled = false;
      if (handled) {
        event.preventDefault();
        event.stopPropagation();
      }
    };

    editor.on('editor-change', check);
    editor.root.addEventListener('keydown', onKeyDown, true);
    return () => {
      editor.off('editor-change', check);
      editor.root.removeEventListener('keydown', onKeyDown, true);
    };
  }, [quillRef, editorKey]);

  // Suggestions for the typed prefix, shortly after typing stops.
  const query = mention?.query;
  useEffect(() => {
    if (query === undefined) {
      setCandidates([]);
      return;
    }
    let cancelled = false;
    const timer = window.setTimeout(() => {
      api.get<Candidate[]>('/forum/mentions', { params: { q: query } })
        .then(res => {
          if (cancelled) return;
          setCandidates(res.data ?? []);
          setActive(0);
        })
        .catch(() => { if (!cancelled) setCandidates([]); });
    }, 150);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [query]);

  if (!mention || items.length === 0) return null;
  return (
    <Paper
      elevation={8}
      sx={{ position: 'fixed', top: mention.top, left: mention.left, zIndex: 1500, minWidth: 180, maxWidth: POPUP_MAX_WIDTH }}
    >
      <Typography variant="caption" color="text.secondary" sx={{ px: 2, pt: 1, display: 'block' }}>
        Mitglied erwähnen
      </Typography>
      <MenuList dense role="listbox" aria-label="Mitglied erwähnen">
        {items.map((item, index) => (
          <MenuItem
            key={item.id}
            selected={index === active}
            role="option"
            aria-selected={index === active}
            // mousedown, so the editor keeps its focus and selection
            onMouseDown={(event) => {
              event.preventDefault();
              insert(item);
            }}
          >
            @{item.userName}
          </MenuItem>
        ))}
      </MenuList>
    </Paper>
  );
}
