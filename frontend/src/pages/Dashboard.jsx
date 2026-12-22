import { useState, useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { useNavigate } from 'react-router-dom';
import ReactQuill from 'react-quill-new';
import 'react-quill-new/dist/quill.snow.css';
import DOMPurify from 'dompurify';
import { io } from 'socket.io-client';
import {
  NotebookPen,
  User,
  LogOut,
  Search,
  Upload,
  Pencil,
  Trash2,
  Download,
  Plus,
  Save,
  X,
  LayoutGrid,
  List,
  Clock,
  Menu,
  FileText,
  FileDown,
  FileJson,
  ArrowUpDown,
  Check,
  ChevronDown,
  Pin,
  PinOff,
  RotateCcw,
  Tag,
  Palette,
  AlertCircle,
} from 'lucide-react';
import api from '../services/api';
import { exportNotePdf, exportNotesPdf } from '../utils/pdf';
import ProfileModal from '../components/ProfileModal';
import ConfirmModal from '../components/ConfirmModal';
import ThemeToggle from '../components/ThemeToggle';
import { useToast } from '../components/Toast';
import useFocusTrap from '../hooks/useFocusTrap';

const htmlPattern = /^<(p|h[1-6]|ul|ol|blockquote)\b[^>]*>[\s\S]*$/i;

const sortOptions = [
  { value: 'newest', label: 'Newest first' },
  { value: 'oldest', label: 'Oldest first' },
];

const MAX_TAGS = 10;
const MAX_TAG_LENGTH = 30;

const colorLabelOptions = [
  { value: 'none', label: 'No color', swatch: 'bg-line' },
  { value: 'rose', label: 'Rose', swatch: 'bg-rose-400' },
  { value: 'amber', label: 'Amber', swatch: 'bg-amber-400' },
  { value: 'emerald', label: 'Emerald', swatch: 'bg-emerald-400' },
  { value: 'sky', label: 'Sky', swatch: 'bg-sky-400' },
  { value: 'violet', label: 'Violet', swatch: 'bg-violet-400' },
];

const getColorOption = (value) =>
  colorLabelOptions.find((option) => option.value === value) || colorLabelOptions[0];

const mergeTags = (existing, rawValue) => {
  const next = [...existing];
  let error = '';
  rawValue
    .split(',')
    .map((part) => part.trim())
    .filter(Boolean)
    .forEach((part) => {
      if (error) return;
      if (next.some((tag) => tag.toLowerCase() === part.toLowerCase())) return;
      if (part.length > MAX_TAG_LENGTH) {
        error = `Tags must be ${MAX_TAG_LENGTH} characters or fewer`;
        return;
      }
      if (next.length >= MAX_TAGS) {
        error = `A note can have at most ${MAX_TAGS} tags`;
        return;
      }
      next.push(part);
    });
  return { tags: next, error };
};

const editorModules = {
  toolbar: [
    [{ header: [1, 2, 3, false] }],
    ['bold', 'italic', 'underline'],
    ['link'],
    [{ list: 'ordered' }, { list: 'bullet' }],
    ['clean'],
  ],
};

const isNoteContentEmpty = (value) => {
  if (typeof value !== 'string' || !value.trim()) return true;
  if (!htmlPattern.test(value)) return false;

  let stripped = '';
  let inTag = false;
  for (let i = 0; i < value.length; i += 1) {
    const ch = value[i];
    if (ch === '<') inTag = true;
    else if (ch === '>') inTag = false;
    else if (!inTag) stripped += ch;
  }

  const normalized = stripped
    .replace(/&nbsp;/gi, ' ')
    .replace(/&#160;/gi, ' ')
    .replace(/&#xa0;/gi, ' ')
    .replace(/&#32;/gi, ' ')
    .replace(/&#x20;/gi, ' ');

  return normalized.trim().length === 0;
};

const formatNoteContent = (content) => {
  if (!content) return 'No content';
  if (htmlPattern.test(content)) {
    return DOMPurify.sanitize(content).replace(/&nbsp;|&#160;|\u00a0/gi, ' ');
  }
  const escaped = content
    .replace(/\u00a0/g, ' ')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
  return escaped.replace(/\n/g, '<br />');
};

const formatTimestamp = (dateValue) => {
  if (!dateValue) return '';
  const date = new Date(dateValue);
  if (Number.isNaN(date.getTime())) return '';
  const datePart = date.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
  const timePart = date.toLocaleTimeString('en-US', {
    hour: 'numeric',
    minute: '2-digit',
  });
  return `${datePart} · ${timePart}`;
};

const escapeHtml = (value) => {
  if (typeof value !== 'string') return '';
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
};

const readStoredUser = () => {
  try {
    return JSON.parse(localStorage.getItem('user') || 'null');
  } catch {
    return null;
  }
};

const isSameSession = (session) => {
  const storedUser = readStoredUser();
  return (
    localStorage.getItem('token') === session.token &&
    (storedUser?.id || null) === session.userId
  );
};

const ensureSession = (session) => {
  if (isSameSession(session)) return true;
  window.location.reload();
  return false;
};

const readDraft = (key) => {
  try {
    const saved = JSON.parse(localStorage.getItem(key) || 'null');
    const savedColor = colorLabelOptions.some((option) => option.value === saved?.colorLabel)
      ? saved.colorLabel
      : 'none';
    return {
      title: saved?.title || '',
      content: saved?.content || '',
      tags: Array.isArray(saved?.tags)
        ? saved.tags.filter((tag) => typeof tag === 'string' && tag.trim()).slice(0, MAX_TAGS)
        : [],
      colorLabel: savedColor,
    };
  } catch {
    return { title: '', content: '', tags: [], colorLabel: 'none' };
  }
};

const Dashboard = () => {
  const [user] = useState(() => readStoredUser());
  const [session] = useState(() => ({
    token: localStorage.getItem('token'),
    userId: readStoredUser()?.id || null,
  }));
  const draftKey = session.userId ? `noteDraft_${session.userId}` : 'noteDraft';
  const [notes, setNotes] = useState([]);
  const [trashedNotes, setTrashedNotes] = useState([]);
  const [activeView, setActiveView] = useState('notes');
  const [title, setTitle] = useState(() => readDraft(draftKey).title);
  const [content, setContent] = useState(() => readDraft(draftKey).content);
  const [tags, setTags] = useState(() => readDraft(draftKey).tags);
  const [tagInput, setTagInput] = useState('');
  const [colorLabel, setColorLabel] = useState(() => readDraft(draftKey).colorLabel);
  const [editId, setEditId] = useState(null);
  const [isEditorOpen, setIsEditorOpen] = useState(false);
  const [editorError, setEditorError] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [sortOrder, setSortOrder] = useState('newest');
  const [viewMode, setViewMode] = useState(
    () => localStorage.getItem('notesViewMode') || 'grid'
  );
  const [sortOpen, setSortOpen] = useState(false);
  const [showProfile, setShowProfile] = useState(false);
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [trashError, setTrashError] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [pinningId, setPinningId] = useState(null);
  const fileInputRef = useRef(null);
  const searchInputRef = useRef(null);
  const notesVersionRef = useRef(0);
  const trashVersionRef = useRef(0);
  const trashRequestRef = useRef(0);
  const noteVersionsRef = useRef(new Map());
  const editorDialogRef = useFocusTrap(isEditorOpen);

  const navigate = useNavigate();
  const toast = useToast();

  const getNoteVersion = (note) =>
    typeof note?.stateVersion === 'number' ? note.stateVersion : 0;

  const isStaleNote = (note) => {
    const known = noteVersionsRef.current.get(note?._id);
    return known !== undefined && getNoteVersion(note) < known;
  };

  const recordNoteVersion = (note) => {
    if (!note?._id) return;
    const known = noteVersionsRef.current.get(note._id);
    const incoming = getNoteVersion(note);
    if (known === undefined || incoming > known) {
      noteVersionsRef.current.set(note._id, incoming);
    }
  };

  const recordNoteVersions = (list) => {
    if (!Array.isArray(list)) return;
    list.forEach(recordNoteVersion);
  };

  const fetchNotes = async () => {
    if (!ensureSession(session)) return;
    const versionAtStart = notesVersionRef.current;
    try {
      const res = await api.get('/notes');
      if (!ensureSession(session)) return;
      if (notesVersionRef.current === versionAtStart) {
        recordNoteVersions(res.data);
        setNotes(res.data);
      } else {
        await fetchNotes();
      }
    } catch (error) {
      if (error.response?.status === 401 || error.response?.status === 403) {
        localStorage.removeItem('token');
        navigate('/login');
        window.location.reload();
      } else {
        toast.error('Failed to load notes. Please check your connection.');
      }
    }
  };

  const fetchTrash = async () => {
    if (!ensureSession(session)) return;
    trashRequestRef.current += 1;
    const requestId = trashRequestRef.current;
    const versionAtStart = trashVersionRef.current;
    try {
      const res = await api.get('/notes/trash');
      if (!ensureSession(session)) return;
      if (requestId !== trashRequestRef.current) return;
      if (trashVersionRef.current === versionAtStart) {
        recordNoteVersions(res.data);
        setTrashedNotes(res.data);
        setTrashError(false);
      } else {
        await fetchTrash();
      }
    } catch (error) {
      if (requestId !== trashRequestRef.current) return;
      if (error.response?.status === 401 || error.response?.status === 403) {
        localStorage.removeItem('token');
        navigate('/login');
        window.location.reload();
      } else {
        setTrashError(true);
      }
    }
  };

  const clearEditorFields = () => {
    setTitle('');
    setContent('');
    setTags([]);
    setColorLabel('none');
    setTagInput('');
    setEditorError('');
  };

  const restoreCreateDraft = () => {
    const draft = readDraft(draftKey);
    setTitle(draft.title);
    setContent(draft.content);
    setTags(draft.tags);
    setColorLabel(draft.colorLabel);
    setTagInput('');
    setEditorError('');
  };

  const reconcileLists = () =>
    Promise.all([fetchNotes(), fetchTrash()]).catch(console.error);

  const resetAfterNoteRemoved = (removedId) => {
    setEditId((current) => {
      if (current !== removedId) return current;
      restoreCreateDraft();
      setIsEditorOpen(false);
      return null;
    });
  };

  useEffect(() => {
    const token = localStorage.getItem('token');
    if (!token) {
      navigate('/login');
      return undefined;
    }

    fetchNotes().catch(console.error);
    fetchTrash().catch(console.error);

    const apiUrl = import.meta.env.VITE_API_URL || 'http://localhost:5000/api';
    const socketUrl = apiUrl.replace(/\/api\/?$/, '');
    const socket = io(socketUrl, {
      auth: { token },
    });

    socket.on('connect', () => {
      fetchNotes().catch(console.error);
      fetchTrash().catch(console.error);
    });

    socket.on('note:created', (newNote) => {
      if (!ensureSession(session)) return;
      if (isStaleNote(newNote)) return;
      recordNoteVersion(newNote);
      notesVersionRef.current += 1;
      setNotes((prev) =>
        prev.some((n) => n._id === newNote._id) ? prev : [newNote, ...prev]
      );
    });

    socket.on('note:updated', (updatedNote) => {
      if (!ensureSession(session)) return;
      if (isStaleNote(updatedNote)) return;
      recordNoteVersion(updatedNote);
      notesVersionRef.current += 1;
      setNotes((prev) =>
        prev.some((n) => n._id === updatedNote._id)
          ? prev.map((n) => (n._id === updatedNote._id ? updatedNote : n))
          : prev
      );
      setTrashedNotes((prev) =>
        prev.map((n) => (n._id === updatedNote._id ? updatedNote : n))
      );
    });

    socket.on('note:trashed', (trashedNote) => {
      if (!ensureSession(session)) return;
      if (isStaleNote(trashedNote)) return;
      recordNoteVersion(trashedNote);
      notesVersionRef.current += 1;
      trashVersionRef.current += 1;
      setNotes((prev) => prev.filter((n) => n._id !== trashedNote._id));
      setTrashedNotes((prev) =>
        prev.some((n) => n._id === trashedNote._id)
          ? prev.map((n) => (n._id === trashedNote._id ? trashedNote : n))
          : [trashedNote, ...prev]
      );
      resetAfterNoteRemoved(trashedNote._id);
    });

    socket.on('note:restored', (restoredNote) => {
      if (!ensureSession(session)) return;
      if (isStaleNote(restoredNote)) return;
      recordNoteVersion(restoredNote);
      notesVersionRef.current += 1;
      trashVersionRef.current += 1;
      setTrashedNotes((prev) => prev.filter((n) => n._id !== restoredNote._id));
      setNotes((prev) =>
        prev.some((n) => n._id === restoredNote._id)
          ? prev.map((n) => (n._id === restoredNote._id ? restoredNote : n))
          : [restoredNote, ...prev]
      );
    });

    socket.on('note:deleted', (deletedId) => {
      if (!ensureSession(session)) return;
      notesVersionRef.current += 1;
      trashVersionRef.current += 1;
      noteVersionsRef.current.set(deletedId, Infinity);
      setNotes((prev) => prev.filter((n) => n._id !== deletedId));
      setTrashedNotes((prev) => prev.filter((n) => n._id !== deletedId));
      resetAfterNoteRemoved(deletedId);
    });

    return () => {
      socket.disconnect();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [navigate]);

  useEffect(() => {
    const handleStorage = (event) => {
      if (event.key !== null && event.key !== 'token' && event.key !== 'user') return;
      if (!isSameSession(session)) {
        window.location.reload();
      }
    };
    window.addEventListener('storage', handleStorage);
    return () => window.removeEventListener('storage', handleStorage);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (editId) return;
    if (
      title.trim() ||
      !isNoteContentEmpty(content) ||
      tags.length > 0 ||
      colorLabel !== 'none'
    ) {
      localStorage.setItem(draftKey, JSON.stringify({ title, content, tags, colorLabel }));
    } else {
      localStorage.removeItem(draftKey);
    }
  }, [title, content, tags, colorLabel, editId, draftKey]);

  useEffect(() => {
    localStorage.setItem('notesViewMode', viewMode);
  }, [viewMode]);

  const openCreateEditor = () => {
    if (editId) {
      setEditId(null);
      restoreCreateDraft();
    } else {
      setEditorError('');
    }
    setActiveView('notes');
    setSidebarOpen(false);
    setIsEditorOpen(true);
  };

  const closeEditor = () => {
    if (isSubmitting) return;
    setIsEditorOpen(false);
    setEditorError('');
    if (editId) {
      setEditId(null);
      restoreCreateDraft();
    }
  };

  useEffect(() => {
    if (!isEditorOpen) return undefined;
    const handleKeyDown = (e) => {
      if (e.key === 'Escape') closeEditor();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isEditorOpen, editId, isSubmitting]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setEditorError('');

    if (isNoteContentEmpty(content)) {
      setEditorError('Note content cannot be empty');
      return;
    }

    const tagResult = mergeTags(tags, tagInput);
    if (tagResult.error) {
      setEditorError(tagResult.error);
      return;
    }
    const noteTags = tagResult.tags;
    if (noteTags.length !== tags.length) {
      setTags(noteTags);
    }
    setTagInput('');

    setIsSubmitting(true);
    if (!ensureSession(session)) {
      setIsSubmitting(false);
      return;
    }

    const isEditing = Boolean(editId);
    if (isEditing && !/^[0-9a-fA-F]{24}$/.test(editId)) {
      setEditorError('Invalid Note ID');
      setIsSubmitting(false);
      return;
    }

    try {
      if (isEditing) {
        await api.put(`/notes/${encodeURIComponent(editId)}`, {
          title,
          content,
          tags: noteTags,
          colorLabel,
        });
        setEditId(null);
        clearEditorFields();
        restoreCreateDraft();
        setIsEditorOpen(false);
        setActiveView('notes');
        toast.updated('Your note has been updated successfully.');
      } else {
        await api.post('/notes', { title, content, tags: noteTags, colorLabel });
        setEditId(null);
        clearEditorFields();
        setIsEditorOpen(false);
        setActiveView('notes');
        localStorage.removeItem(draftKey);
        toast.success('Your new note has been saved successfully.');
      }
      fetchNotes().catch(console.error);
    } catch {
      setEditorError(isEditing ? 'Failed to update note' : 'Failed to create note');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleEditClick = (note) => {
    setEditId(note._id);
    setEditorError('');
    setTitle(note.title);
    let editableContent = note.content || '';
    if (editableContent && !htmlPattern.test(editableContent)) {
      editableContent = editableContent
        .split('\n')
        .map((line) => {
          const escaped = line
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;');
          return `<p>${escaped}</p>`;
        })
        .join('');
    }
    setContent(editableContent);
    setTags(Array.isArray(note.tags) ? note.tags : []);
    setColorLabel(getColorOption(note.colorLabel).value);
    setTagInput('');
    setSidebarOpen(false);
    setIsEditorOpen(true);
  };

  const handleDelete = (id) => {
    if (!/^[0-9a-fA-F]{24}$/.test(id)) {
      toast.error('Invalid Note ID');
      return;
    }
    setDeleteTarget({ id, permanent: false });
  };

  const handlePermanentDelete = (note) => {
    if (!/^[0-9a-fA-F]{24}$/.test(note._id)) {
      toast.error('Invalid Note ID');
      return;
    }
    setDeleteTarget({ id: note._id, permanent: true, deletedAt: note.deletedAt });
  };

  const confirmDelete = async () => {
    const target = deleteTarget;
    setDeleteTarget(null);
    if (!target) return;
    if (!ensureSession(session)) return;

    const { id, permanent, deletedAt } = target;
    const notesVersionAtStart = notesVersionRef.current;
    const trashVersionAtStart = trashVersionRef.current;
    const versionsChanged = () =>
      notesVersionRef.current !== notesVersionAtStart ||
      trashVersionRef.current !== trashVersionAtStart;

    try {
      if (permanent) {
        await api.delete(`/notes/${encodeURIComponent(id)}/permanent`, {
          data: { deletedAt },
        });
        if (!ensureSession(session)) return;
        if (versionsChanged()) {
          noteVersionsRef.current.set(id, Infinity);
          toast.deleted('Your note has been deleted permanently.');
          await reconcileLists();
        } else {
          notesVersionRef.current += 1;
          trashVersionRef.current += 1;
          noteVersionsRef.current.set(id, Infinity);
          setNotes((prev) => prev.filter((n) => n._id !== id));
          setTrashedNotes((prev) => prev.filter((n) => n._id !== id));
          toast.deleted('Your note has been deleted permanently.');
        }
      } else {
        const res = await api.patch(`/notes/${encodeURIComponent(id)}/trash`);
        if (!ensureSession(session)) return;
        const trashedNote = res.data?.note;
        if (editId === id) closeEditor();
        if (versionsChanged() || !trashedNote?._id || isStaleNote(trashedNote)) {
          toast.deleted('Note moved to Trash. You can restore it later.');
          await reconcileLists();
        } else {
          recordNoteVersion(trashedNote);
          notesVersionRef.current += 1;
          trashVersionRef.current += 1;
          setNotes((prev) => prev.filter((n) => n._id !== id));
          setTrashedNotes((prev) =>
            prev.some((n) => n._id === id)
              ? prev.map((n) => (n._id === id ? trashedNote : n))
              : [trashedNote, ...prev]
          );
          toast.deleted('Note moved to Trash. You can restore it later.');
        }
      }
      window.setTimeout(() => {
        if (document.activeElement === document.body) {
          searchInputRef.current?.focus();
        }
      }, 0);
    } catch (error) {
      const status = error.response?.status;
      if (status === 409 || status === 404) {
        await reconcileLists();
        if (permanent) {
          toast.error('This note is no longer in Trash. Nothing was deleted.');
        } else if (status === 409) {
          toast.error('This note was already moved to Trash.');
        } else {
          toast.error('This note could not be moved to Trash. Your notes were refreshed.');
        }
      } else {
        toast.error(
          permanent ? 'Failed to delete note permanently' : 'Failed to move note to trash'
        );
      }
    }
  };

  const handleRestore = async (note) => {
    const id = note?._id;
    if (!/^[0-9a-fA-F]{24}$/.test(id || '')) {
      toast.error('Invalid Note ID');
      return;
    }
    if (!ensureSession(session)) return;

    const notesVersionAtStart = notesVersionRef.current;
    const trashVersionAtStart = trashVersionRef.current;
    try {
      const res = await api.patch(`/notes/${encodeURIComponent(id)}/restore`, {
        deletedAt: note.deletedAt,
      });
      if (!ensureSession(session)) return;
      const restoredNote = res.data;
      const versionsChanged =
        notesVersionRef.current !== notesVersionAtStart ||
        trashVersionRef.current !== trashVersionAtStart;
      if (versionsChanged || !restoredNote?._id || isStaleNote(restoredNote)) {
        toast.success('Note restored successfully.');
        await reconcileLists();
        return;
      }
      recordNoteVersion(restoredNote);
      notesVersionRef.current += 1;
      trashVersionRef.current += 1;
      setTrashedNotes((prev) => prev.filter((n) => n._id !== id));
      setNotes((prev) =>
        prev.some((n) => n._id === id)
          ? prev.map((n) => (n._id === id ? restoredNote : n))
          : [restoredNote, ...prev]
      );
      toast.success('Note restored successfully.');
    } catch (error) {
      const status = error.response?.status;
      if (status === 409 || status === 404) {
        await reconcileLists();
        toast.error('This note is no longer in Trash.');
      } else {
        toast.error('Failed to restore note');
      }
    }
  };

  const handleTogglePin = async (note) => {
    if (!/^[0-9a-fA-F]{24}$/.test(note._id) || pinningId) return;
    if (!ensureSession(session)) return;

    const nextPinned = !note.isPinned;
    const notesVersionAtStart = notesVersionRef.current;
    setPinningId(note._id);
    try {
      const res = await api.patch(`/notes/${encodeURIComponent(note._id)}/pin`, {
        isPinned: nextPinned,
      });
      if (!ensureSession(session)) return;
      if (
        notesVersionRef.current !== notesVersionAtStart ||
        !res.data?._id ||
        isStaleNote(res.data)
      ) {
        toast.updated(nextPinned ? 'Note pinned to top.' : 'Note unpinned.');
        await reconcileLists();
        return;
      }
      recordNoteVersion(res.data);
      notesVersionRef.current += 1;
      setNotes((prev) =>
        prev.map((n) => (n._id === note._id ? { ...n, ...res.data } : n))
      );
      toast.updated(nextPinned ? 'Note pinned to top.' : 'Note unpinned.');
    } catch (error) {
      const status = error.response?.status;
      if (status === 409 || status === 404) {
        await reconcileLists();
        toast.error('This note is no longer available.');
      } else {
        toast.error(nextPinned ? 'Failed to pin note' : 'Failed to unpin note');
      }
    } finally {
      setPinningId(null);
    }
  };

  const addTag = () => {
    const result = mergeTags(tags, tagInput);
    if (result.error) {
      setEditorError(result.error);
    } else {
      setEditorError('');
    }
    if (result.tags.length !== tags.length) setTags(result.tags);
    setTagInput('');
  };

  const handleTagKeyDown = (e) => {
    if (e.key === 'Enter' || e.key === ',') {
      e.preventDefault();
      addTag();
    } else if (e.key === 'Backspace' && !tagInput && tags.length > 0) {
      setTags((prev) => prev.slice(0, -1));
    }
  };

  const handleLogout = () => {
    localStorage.removeItem('token');
    localStorage.removeItem('user');
    navigate('/login');
    window.location.reload();
  };

  const handleExportPDF = async () => {
    setSidebarOpen(false);
    try {
      await exportNotesPdf(notes);
    } catch {
      toast.error('Failed to export PDF');
    }
  };

  const handleExportSinglePDF = async (note) => {
    try {
      await exportNotePdf(note);
    } catch {
      toast.error('Failed to export PDF');
    }
  };

  const handleExportWord = () => {
    const htmlContent = notes
      .map(
        (n) =>
          `<h2>${escapeHtml(n.title || 'Untitled')}</h2><div>${formatNoteContent(n.content)}</div><hr/>`
      )
      .join('');
    const docHtml = `<html><head><meta charset="utf-8"></head><body>${htmlContent}</body></html>`;
    const blob = new Blob([docHtml], { type: 'application/msword' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'notes-export.doc';
    link.click();
    URL.revokeObjectURL(url);
  };

  const handleExport = () => {
    const data = notes.map(
      ({
        title: noteTitle,
        content: noteContent,
        createdAt,
        tags: noteTags,
        colorLabel: noteColorLabel,
      }) => ({
        title: noteTitle,
        content: noteContent,
        createdAt,
        tags: Array.isArray(noteTags) ? noteTags : [],
        colorLabel: noteColorLabel || 'none',
      })
    );
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'notes-backup.json';
    link.click();
    URL.revokeObjectURL(url);
  };

  const handleImport = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;

    let importedCount = 0;
    let skippedCount = 0;

    try {
      const text = await file.text();
      const imported = JSON.parse(text);
      if (!Array.isArray(imported)) {
        toast.error('Invalid file format');
        return;
      }

      for (const item of imported) {
        if (!ensureSession(session)) return;
        const hasTitle = typeof item?.title === 'string' && item.title.trim();
        const contentIsString = typeof item?.content === 'string';
        const hasValidContent = contentIsString && !isNoteContentEmpty(item.content);
        const isLegacyEmpty =
          item?.content == null || (contentIsString && isNoteContentEmpty(item.content));
        const rawImportTags = Array.isArray(item?.tags)
          ? item.tags.filter((tag) => typeof tag === 'string' && tag.trim())
          : [];
        const hasInvalidTag = rawImportTags.some(
          (tag) => tag.trim().length > MAX_TAG_LENGTH
        );
        const importTags = rawImportTags.slice(0, MAX_TAGS).map((tag) => tag.trim());
        if (hasTitle && (hasValidContent || isLegacyEmpty) && !hasInvalidTag) {
          await api.post('/notes', {
            title: item.title.trim(),
            content: hasValidContent ? item.content : '<p>No content</p>',
            tags: importTags,
            colorLabel: getColorOption(item?.colorLabel).value,
          });
          importedCount += 1;
        } else {
          skippedCount += 1;
        }
      }

      if (importedCount > 0) {
        fetchNotes().catch(console.error);
      }

      if (importedCount === 0) {
        toast.info(`No valid notes found (${skippedCount} skipped)`);
      } else if (skippedCount > 0) {
        toast.info(`Imported ${importedCount} note(s), skipped ${skippedCount} invalid record(s)`);
      } else {
        toast.success(`Imported ${importedCount} note(s) successfully`);
      }
    } catch {
      if (importedCount > 0) {
        fetchNotes().catch(console.error);
        toast.error(`Import failed partway: ${importedCount} note(s) imported before error`);
      } else {
        toast.error('Failed to import notes');
      }
    } finally {
      e.target.value = '';
    }
  };

  const getPlainText = (html) => {
    if (typeof html !== 'string') return '';
    if (!htmlPattern.test(html)) return html;
    const withSpaces = html
      .replace(/<br\s*\/?>/gi, ' ')
      .replace(/<\/(p|div|li|h[1-6]|blockquote)>/gi, ' ');
    let text = '';
    let inTag = false;
    for (let i = 0; i < withSpaces.length; i += 1) {
      const ch = withSpaces[i];
      if (ch === '<') inTag = true;
      else if (ch === '>') inTag = false;
      else if (!inTag) text += ch;
    }
    const decoder = document.createElement('textarea');
    decoder.innerHTML = text;
    return decoder.value.replace(/\u00a0/g, ' ');
  };

  const plainEditorText = getPlainText(content).trim();
  const wordCount = plainEditorText ? plainEditorText.split(/\s+/).length : 0;
  const charCount = plainEditorText.length;
  const hasDraft = Boolean(
    !editId &&
      (title.trim() ||
        !isNoteContentEmpty(content) ||
        tags.length > 0 ||
        colorLabel !== 'none')
  );

  const normalizedQuery = searchQuery.trim().toLowerCase();
  const matchesSearch = (note) => {
    if (!normalizedQuery) return true;
    const titleMatch = (note.title || '').toLowerCase().includes(normalizedQuery);
    const contentMatch = getPlainText(note.content || '').toLowerCase().includes(normalizedQuery);
    const tagMatch =
      Array.isArray(note.tags) &&
      note.tags.some((tag) => tag.toLowerCase().includes(normalizedQuery));
    return titleMatch || contentMatch || tagMatch;
  };

  const filteredNotes = notes
    .filter(matchesSearch)
    .sort((a, b) => {
      const pinDiff = Number(Boolean(b.isPinned)) - Number(Boolean(a.isPinned));
      if (pinDiff !== 0) return pinDiff;
      const dateA = new Date(a.createdAt || 0).getTime();
      const dateB = new Date(b.createdAt || 0).getTime();
      return sortOrder === 'newest' ? dateB - dateA : dateA - dateB;
    });

  const filteredTrashNotes = trashedNotes
    .filter(matchesSearch)
    .sort(
      (a, b) => new Date(b.deletedAt || 0).getTime() - new Date(a.deletedAt || 0).getTime()
    );

  const isTrashView = activeView === 'trash';
  const visibleNotes = isTrashView ? filteredTrashNotes : filteredNotes;
  const viewTotalCount = isTrashView ? trashedNotes.length : notes.length;

  const switchView = (view) => {
    setActiveView(view);
    setSortOpen(false);
    setSidebarOpen(false);
  };

  let emptyTitle = 'No notes yet';
  let emptyMessage = 'Create your first note to get started.';
  if (viewTotalCount > 0) {
    emptyTitle = 'No notes match your search';
    emptyMessage = 'Try a different keyword or clear the search.';
  }
  if (isTrashView) {
    emptyTitle = viewTotalCount === 0 ? 'Trash is empty' : 'No trashed notes match your search';
    emptyMessage =
      viewTotalCount === 0
        ? 'Deleted notes will appear here so you can restore them.'
        : 'Try a different keyword or clear the search.';
  }

  const userInitial = (user?.name || 'U').trim().charAt(0).toUpperCase();

  const sidebarItemClass =
    'w-full flex items-center gap-2.5 px-3 h-9 text-sm text-muted hover:bg-card hover:text-ink rounded-lg transition cursor-pointer';

  const cardActionClass =
    'inline-flex items-center justify-center gap-1.5 h-8 px-2.5 text-xs font-medium rounded-full transition cursor-pointer';

  return (
    <div className="min-h-screen bg-canvas flex transition-colors">
      {sidebarOpen && (
        <div
          className="no-print fixed inset-0 z-30 bg-black/40 lg:hidden"
          onClick={() => setSidebarOpen(false)}
        />
      )}

      <aside
        className={`no-print fixed lg:sticky top-0 left-0 z-40 h-screen w-60 shrink-0 bg-panel border-r border-line flex flex-col justify-between p-4 transition-transform duration-200 ${
          sidebarOpen ? 'translate-x-0' : '-translate-x-full lg:translate-x-0'
        }`}
      >
        <div className="space-y-5">
          <div className="flex items-center justify-between px-1">
            <div className="flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-lg bg-ink text-canvas flex items-center justify-center shrink-0">
                <NotebookPen className="w-4 h-4" />
              </div>
              <span className="text-[15px] font-semibold text-ink tracking-tight">
                Notes
              </span>
            </div>
            <button
              type="button"
              onClick={() => setSidebarOpen(false)}
              aria-label="Close sidebar"
              className="lg:hidden p-1 text-muted hover:text-ink cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          <button
            type="button"
            onClick={openCreateEditor}
            className="w-full inline-flex items-center justify-center gap-2 h-10 px-4 text-sm font-medium bg-ink text-canvas hover:opacity-90 rounded-lg transition cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            New Note
          </button>

          <nav className="space-y-1">
            <p className="px-2 text-[11px] font-semibold text-muted uppercase tracking-wider mb-2">
              Workspace
            </p>
            <button
              type="button"
              onClick={() => switchView('notes')}
              aria-current={!isTrashView ? 'page' : undefined}
              className={`w-full flex items-center justify-between px-3 h-9 rounded-lg border text-sm font-medium transition cursor-pointer ${
                !isTrashView
                  ? 'bg-card border-line text-ink'
                  : 'border-transparent text-muted hover:bg-card hover:text-ink'
              }`}
            >
              <span className="inline-flex items-center gap-2.5">
                <FileText className={`w-4 h-4 ${!isTrashView ? 'text-accent' : ''}`} />
                All Notes
              </span>
              <span className="text-[11px] px-1.5 py-0.5 rounded-md bg-panel text-muted">
                {notes.length}
              </span>
            </button>
            <button
              type="button"
              onClick={() => switchView('trash')}
              aria-current={isTrashView ? 'page' : undefined}
              className={`w-full flex items-center justify-between px-3 h-9 rounded-lg border text-sm font-medium transition cursor-pointer ${
                isTrashView
                  ? 'bg-card border-line text-ink'
                  : 'border-transparent text-muted hover:bg-card hover:text-ink'
              }`}
            >
              <span className="inline-flex items-center gap-2.5">
                <Trash2 className={`w-4 h-4 ${isTrashView ? 'text-danger' : ''}`} />
                Trash
              </span>
              <span className="text-[11px] px-1.5 py-0.5 rounded-md bg-panel text-muted">
                {trashedNotes.length}
              </span>
            </button>
          </nav>

          <div className="space-y-0.5">
            <p className="px-2 text-[11px] font-semibold text-muted uppercase tracking-wider mb-2">
              Data
            </p>
            <button type="button" onClick={handleExportPDF} className={sidebarItemClass}>
              <FileDown className="w-4 h-4" />
              Export PDF
            </button>
            <button
              type="button"
              onClick={() => {
                handleExportWord();
                setSidebarOpen(false);
              }}
              className={sidebarItemClass}
            >
              <Download className="w-4 h-4" />
              Export Word (.doc)
            </button>
            <button
              type="button"
              onClick={() => {
                handleExport();
                setSidebarOpen(false);
              }}
              className={sidebarItemClass}
            >
              <FileJson className="w-4 h-4" />
              Backup JSON
            </button>
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className={sidebarItemClass}
            >
              <Upload className="w-4 h-4" />
              Import JSON
            </button>
            <input
              ref={fileInputRef}
              type="file"
              accept=".json"
              onChange={handleImport}
              hidden
            />
          </div>
        </div>

        <div className="pt-4 border-t border-line space-y-3">
          <div className="flex items-center gap-3 px-1">
            <div className="w-9 h-9 rounded-full bg-card border border-line text-ink text-sm font-semibold flex items-center justify-center shrink-0">
              {userInitial}
            </div>
            <div className="min-w-0">
              <p className="text-sm font-medium text-ink leading-snug break-words">
                {user?.name || 'User'}
              </p>
              <p
                title={user?.email || ''}
                className="text-[11px] text-muted leading-snug truncate"
              >
                {user?.email || ''}
              </p>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => {
                setShowProfile(true);
                setSidebarOpen(false);
              }}
              className="inline-flex items-center justify-center gap-1.5 h-9 px-2.5 text-xs font-medium text-ink bg-card border border-line hover:bg-canvas rounded-lg transition cursor-pointer"
            >
              <User className="w-3.5 h-3.5" />
              Profile
            </button>
            <button
              type="button"
              onClick={handleLogout}
              className="inline-flex items-center justify-center gap-1.5 h-9 px-2.5 text-xs font-medium text-danger bg-danger-soft hover:opacity-85 rounded-lg transition cursor-pointer"
            >
              <LogOut className="w-3.5 h-3.5" />
              Logout
            </button>
          </div>
        </div>
      </aside>

      <div className="flex-1 min-w-0 flex flex-col">
        <header className="no-print sticky top-0 z-20 bg-canvas/90 backdrop-blur border-b border-line">
          <div className="px-4 sm:px-6 lg:px-8 py-4 flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
            <div className="flex items-center justify-between gap-3 min-w-0">
              <div className="flex items-center gap-3 min-w-0">
                <button
                  type="button"
                  onClick={() => setSidebarOpen(true)}
                  aria-label="Open sidebar"
                  className="lg:hidden p-2 -ml-2 text-muted hover:text-ink hover:bg-panel rounded-lg cursor-pointer"
                >
                  <Menu className="w-5 h-5" />
                </button>
                <div className="min-w-0">
                  <h1 className="text-lg font-semibold text-ink tracking-tight truncate">
                    {isTrashView ? 'Trash' : 'My Notes'}
                  </h1>
                  <p className="text-xs text-muted">
                    {isTrashView
                      ? `${visibleNotes.length} deleted ${visibleNotes.length === 1 ? 'note' : 'notes'}`
                      : `${visibleNotes.length} ${visibleNotes.length === 1 ? 'note' : 'notes'}`}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={openCreateEditor}
                aria-label="New note"
                className="lg:hidden inline-flex items-center justify-center w-9 h-9 rounded-lg bg-ink text-canvas hover:opacity-90 transition cursor-pointer shrink-0"
              >
                <Plus className="w-4 h-4" />
              </button>
            </div>

            <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
              <div className="relative w-full sm:w-56 md:w-72">
                <Search className="w-4 h-4 text-muted absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  ref={searchInputRef}
                  type="text"
                  placeholder={isTrashView ? 'Search trash...' : 'Search notes...'}
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="w-full h-9 pl-9 pr-9 text-sm bg-card border border-line rounded-lg text-ink placeholder:text-muted/70 focus:outline-none focus:border-accent focus:ring-2 focus:ring-accent/15 transition"
                />
                {searchQuery && (
                  <button
                    type="button"
                    onClick={() => setSearchQuery('')}
                    aria-label="Clear search"
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-muted hover:text-ink p-0.5 cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>

              <div className="flex items-center justify-end gap-2">
                {!isTrashView && (
                <div
                  className="relative"
                  onKeyDown={(e) => {
                    if (e.key === 'Escape') setSortOpen(false);
                  }}
                >
                  <button
                    type="button"
                    onClick={() => setSortOpen((prev) => !prev)}
                    aria-label="Sort notes"
                    aria-haspopup="menu"
                    aria-expanded={sortOpen}
                    className={`inline-flex items-center gap-1.5 h-9 pl-2.5 pr-2 text-sm font-medium border border-line rounded-lg transition cursor-pointer ${
                      sortOpen ? 'bg-panel text-ink' : 'bg-card text-ink hover:bg-panel'
                    }`}
                  >
                    <ArrowUpDown className="w-3.5 h-3.5 text-muted" />
                    <span>{sortOrder === 'newest' ? 'Newest' : 'Oldest'}</span>
                    <ChevronDown
                      className={`w-3.5 h-3.5 text-muted transition-transform ${
                        sortOpen ? 'rotate-180' : ''
                      }`}
                    />
                  </button>

                  {sortOpen && (
                    <>
                      <div
                        className="fixed inset-0 z-10"
                        onClick={() => setSortOpen(false)}
                      />
                      <div
                        role="menu"
                        aria-label="Sort notes"
                        className="absolute right-0 top-full mt-1.5 z-20 w-40 p-1 bg-card border border-line rounded-lg shadow-lg"
                      >
                        {sortOptions.map((option) => {
                          const active = sortOrder === option.value;
                          return (
                            <button
                              key={option.value}
                              type="button"
                              role="menuitemradio"
                              aria-checked={active}
                              onClick={() => {
                                setSortOrder(option.value);
                                setSortOpen(false);
                              }}
                              className={`w-full flex items-center justify-between h-8 px-2.5 text-sm rounded-md transition cursor-pointer ${
                                active
                                  ? 'bg-panel text-ink font-medium'
                                  : 'text-muted hover:bg-panel hover:text-ink'
                              }`}
                            >
                              {option.label}
                              {active && <Check className="w-3.5 h-3.5 text-accent" />}
                            </button>
                          );
                        })}
                      </div>
                    </>
                  )}
                </div>
                )}

                <div className="inline-flex h-9 rounded-lg border border-line bg-card overflow-hidden">
                  <button
                    type="button"
                    onClick={() => setViewMode('grid')}
                    aria-label="Grid view"
                    className={`w-9 inline-flex items-center justify-center transition cursor-pointer ${
                      viewMode === 'grid'
                        ? 'bg-ink text-canvas'
                        : 'text-muted hover:text-ink hover:bg-panel'
                    }`}
                  >
                    <LayoutGrid className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setViewMode('list')}
                    aria-label="List view"
                    className={`w-9 inline-flex items-center justify-center border-l border-line transition cursor-pointer ${
                      viewMode === 'list'
                        ? 'bg-ink text-canvas'
                        : 'text-muted hover:text-ink hover:bg-panel'
                    }`}
                  >
                    <List className="w-4 h-4" />
                  </button>
                </div>

                <ThemeToggle />
              </div>
            </div>
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-6xl w-full mx-auto">
          <section>
            {isTrashView && trashError ? (
              <div
                role="alert"
                className="bg-card rounded-xl border border-line px-6 py-16 text-center"
              >
                <div className="w-11 h-11 mx-auto rounded-full bg-danger-soft text-danger flex items-center justify-center mb-3">
                  <AlertCircle className="w-5 h-5" />
                </div>
                <p className="text-sm font-medium text-ink">Couldn&apos;t load Trash</p>
                <p className="text-sm text-muted mt-1">
                  Check your connection and try again. Your trashed notes are still safe.
                </p>
                <button
                  type="button"
                  onClick={() => fetchTrash()}
                  className="mt-4 inline-flex items-center gap-1.5 h-9 px-4 text-sm font-medium bg-ink text-canvas hover:opacity-90 rounded-lg transition cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  Retry
                </button>
              </div>
            ) : visibleNotes.length === 0 ? (
              <div className="bg-card rounded-xl border border-dashed border-line px-6 py-16 text-center">
                <div
                  className={`w-11 h-11 mx-auto rounded-full bg-panel flex items-center justify-center mb-3 ${
                    isTrashView ? 'text-danger' : 'text-muted'
                  }`}
                >
                  {isTrashView ? <Trash2 className="w-5 h-5" /> : <FileText className="w-5 h-5" />}
                </div>
                <p className="text-sm font-medium text-ink">{emptyTitle}</p>
                <p className="text-sm text-muted mt-1">{emptyMessage}</p>
                {!isTrashView && viewTotalCount === 0 && (
                  <button
                    type="button"
                    onClick={openCreateEditor}
                    className="mt-4 inline-flex items-center gap-1.5 h-9 px-4 text-sm font-medium bg-ink text-canvas hover:opacity-90 rounded-lg transition cursor-pointer"
                  >
                    <Plus className="w-4 h-4" />
                    Create your first note
                  </button>
                )}
              </div>
            ) : (
              <div
                className={
                  viewMode === 'grid'
                    ? 'grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4'
                    : 'flex flex-col gap-3'
                }
              >
                {visibleNotes.map((note) => {
                  const plainText = getPlainText(note.content || '').trim();
                  const noteWordCount = plainText ? plainText.split(/\s+/).length : 0;
                  const listButtonClass = viewMode === 'list' ? 'sm:w-full sm:justify-start' : '';
                  const noteTags = Array.isArray(note.tags) ? note.tags : [];
                  const noteColor = getColorOption(note.colorLabel).value;
                  return (
                    <article
                      key={note._id}
                      data-color={noteColor}
                      className={`note-card group bg-card rounded-[22px] border border-line ${
                        viewMode === 'list'
                          ? 'flex flex-col sm:flex-row gap-4 sm:gap-6 p-5 sm:p-6'
                          : 'flex flex-col p-5 sm:p-6'
                      }`}
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex items-start gap-3.5">
                          <div className="note-icon w-11 h-11 rounded-2xl flex items-center justify-center shrink-0">
                            {isTrashView ? (
                              <Trash2 className="w-5 h-5" strokeWidth={1.9} />
                            ) : (
                              <NotebookPen className="w-5 h-5" strokeWidth={1.9} />
                            )}
                          </div>
                          <div className="min-w-0 flex-1 pt-0.5">
                            <div className="flex items-start justify-between gap-2">
                              <h3
                                title={note.title}
                                className="text-[17px] font-semibold text-ink leading-snug tracking-[-0.01em] break-words min-w-0 flex-1"
                              >
                                {note.title}
                              </h3>
                              {!isTrashView && (
                                <button
                                  type="button"
                                  onClick={() => handleTogglePin(note)}
                                  disabled={pinningId === note._id}
                                  aria-label={note.isPinned ? 'Unpin note' : 'Pin note'}
                                  title={note.isPinned ? 'Unpin note' : 'Pin note'}
                                  className={`note-pin-btn no-print inline-flex items-center justify-center w-8 h-8 rounded-lg border transition cursor-pointer shrink-0 disabled:opacity-50 ${
                                    note.isPinned
                                      ? 'is-pinned bg-accent-soft border-line text-accent'
                                      : 'bg-card border-line text-muted hover:text-ink hover:bg-panel'
                                  }`}
                                >
                                  {note.isPinned ? (
                                    <PinOff className="w-3.5 h-3.5" />
                                  ) : (
                                    <Pin className="w-3.5 h-3.5" />
                                  )}
                                </button>
                              )}
                            </div>
                            {(isTrashView ? note.deletedAt : note.updatedAt || note.createdAt) && (
                              <div className="flex flex-wrap items-center gap-x-2 gap-y-1 mt-1.5">
                                <p className="inline-flex items-center gap-1.5 text-xs text-muted">
                                  {isTrashView ? (
                                    <Trash2 className="w-3.5 h-3.5" />
                                  ) : (
                                    <Clock className="w-3.5 h-3.5" />
                                  )}
                                  {isTrashView
                                    ? `Deleted ${formatTimestamp(note.deletedAt)}`
                                    : formatTimestamp(note.updatedAt || note.createdAt)}
                                </p>
                                {note.isPinned && !isTrashView && (
                                  <span className="note-pinned-badge inline-flex items-center gap-1 h-5 px-1.5 rounded-full bg-accent-soft text-accent text-[10px] font-semibold uppercase tracking-wide">
                                    <Pin className="w-2.5 h-2.5" />
                                    Pinned
                                  </span>
                                )}
                              </div>
                            )}
                          </div>
                        </div>

                        {noteTags.length > 0 && (
                          <div className="flex flex-wrap items-center gap-1.5 mt-3">
                            {noteTags.map((tag) => (
                              <span
                                key={tag}
                                className="inline-flex items-center gap-1 h-6 px-2 rounded-full bg-panel border border-line text-[11px] font-medium text-muted"
                              >
                                <Tag className="w-3 h-3" />
                                {tag}
                              </span>
                            ))}
                          </div>
                        )}

                        <div
                          className="note-content text-sm leading-7 break-words mt-4"
                          dangerouslySetInnerHTML={{
                            __html: formatNoteContent(note.content),
                          }}
                        />
                      </div>

                      <div
                        className={`note-card-footer no-print flex items-center gap-2 ${
                          viewMode === 'list'
                            ? 'shrink-0 justify-end pt-4 border-t border-line sm:justify-start sm:pt-0 sm:border-t-0 sm:border-l sm:pl-5 sm:flex-col sm:items-stretch sm:w-32'
                            : 'mt-5 pt-4 border-t border-line/80 justify-between'
                        }`}
                      >
                        {viewMode === 'grid' && (
                          <span className="note-word-count inline-flex items-center h-7 px-2.5 rounded-full bg-canvas border border-line text-[11px] font-medium text-muted">
                            {noteWordCount} {noteWordCount === 1 ? 'word' : 'words'}
                          </span>
                        )}
                        <div
                          className={`flex items-center gap-1 ${
                            viewMode === 'list' ? 'sm:flex-col sm:items-stretch' : ''
                          }`}
                        >
                          {isTrashView ? (
                            <>
                              <button
                                type="button"
                                onClick={() => handleRestore(note)}
                                className={`${cardActionClass} note-edit-btn bg-accent-soft text-accent hover:opacity-80 ${listButtonClass}`}
                              >
                                <RotateCcw className="w-3.5 h-3.5" />
                                Restore
                              </button>
                              <button
                                type="button"
                                onClick={() => handlePermanentDelete(note)}
                                className={`${cardActionClass} text-muted hover:text-danger hover:bg-danger-soft ${listButtonClass}`}
                                aria-label="Delete note permanently"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                                Delete
                              </button>
                            </>
                          ) : (
                            <>
                              <button
                                type="button"
                                onClick={() => handleEditClick(note)}
                                className={`${cardActionClass} note-edit-btn bg-accent-soft text-accent hover:opacity-80 ${listButtonClass}`}
                              >
                                <Pencil className="w-3.5 h-3.5" />
                                Edit
                              </button>

                              <button
                                type="button"
                                onClick={() => handleExportSinglePDF(note)}
                                className={`${cardActionClass} text-muted hover:text-ink hover:bg-canvas ${listButtonClass}`}
                              >
                                <FileDown className="w-3.5 h-3.5" />
                                PDF
                              </button>

                              <button
                                type="button"
                                onClick={() => handleDelete(note._id)}
                                className={`${cardActionClass} text-muted hover:text-danger hover:bg-danger-soft ${listButtonClass}`}
                                aria-label="Move note to trash"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                                Trash
                              </button>
                            </>
                          )}
                        </div>
                      </div>
                    </article>
                  );
                })}
              </div>
            )}
          </section>
        </main>
      </div>

      {isEditorOpen &&
        createPortal(
          <div
            className="no-print fixed inset-0 z-50 bg-black/50 backdrop-blur-sm flex items-start sm:items-center justify-center p-0 sm:p-4 overflow-y-auto"
            onClick={closeEditor}
          >
          <div
            ref={editorDialogRef}
            role="dialog"
            aria-modal="true"
            aria-labelledby="editor-title"
            tabIndex={-1}
            className="w-full sm:max-w-2xl min-h-screen sm:min-h-0 sm:my-6 sm:max-h-[90vh] bg-card sm:rounded-2xl border border-line shadow-2xl flex flex-col overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between gap-3 px-5 sm:px-6 py-4 border-b border-line">
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-9 h-9 rounded-xl bg-accent-soft border border-line/70 text-accent flex items-center justify-center shrink-0">
                  {editId ? <Pencil className="w-4 h-4" /> : <NotebookPen className="w-4 h-4" />}
                </div>
                <div className="min-w-0">
                  <h2 id="editor-title" className="text-base font-semibold text-ink tracking-tight">
                    {editId ? 'Edit note' : 'New note'}
                  </h2>
                  <p className="text-[11px] font-medium uppercase tracking-wider text-muted mt-0.5">
                    {editId ? 'Update your note' : 'Capture a new thought'}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={closeEditor}
                disabled={isSubmitting}
                aria-label="Close editor"
                className="inline-flex items-center justify-center w-8 h-8 text-muted hover:text-ink hover:bg-panel rounded-lg transition cursor-pointer disabled:opacity-60 shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="flex-1 min-h-0 flex flex-col">
              <div className="px-5 sm:px-6 pt-5 pb-5 space-y-5 flex-1 overflow-y-auto">
                <div>
                  <label
                    htmlFor="note-title"
                    className="block text-[11px] font-semibold uppercase tracking-wider text-muted mb-2"
                  >
                    Title
                  </label>
                  <input
                    id="note-title"
                    type="text"
                    placeholder="Give your note a title..."
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    required
                    data-autofocus
                    className="w-full bg-transparent border-0 border-b border-line pb-2.5 text-xl sm:text-2xl font-semibold tracking-tight text-ink placeholder:text-muted/45 focus:outline-none focus:border-accent transition"
                  />
                </div>

                <div>
                  <div className="flex items-center justify-between gap-2 mb-2">
                    <p className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-muted">
                      <Palette className="w-3.5 h-3.5" />
                      Color label
                    </p>
                    <span className="text-[11px] font-medium text-muted">
                      {getColorOption(colorLabel).label}
                    </span>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    {colorLabelOptions.map((option) => {
                      const active = colorLabel === option.value;
                      return (
                        <button
                          key={option.value}
                          type="button"
                          onClick={() => setColorLabel(option.value)}
                          aria-label={`${option.label} color label`}
                          aria-pressed={active}
                          title={option.label}
                          className={`inline-flex items-center justify-center w-8 h-8 rounded-full border transition cursor-pointer ${
                            active
                              ? 'border-accent ring-2 ring-accent/30 ring-offset-2 ring-offset-card'
                              : 'border-line hover:border-line-hover'
                          }`}
                        >
                          <span
                            className={`w-4 h-4 rounded-full ${option.swatch} ${
                              option.value === 'none' ? 'border border-line' : ''
                            }`}
                          />
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div>
                  <div className="flex items-center justify-between gap-2 mb-2">
                    <label
                      htmlFor="note-tags"
                      className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-muted"
                    >
                      <Tag className="w-3.5 h-3.5" />
                      Tags
                    </label>
                    <span className="text-[11px] font-medium text-muted">
                      {tags.length}/{MAX_TAGS}
                    </span>
                  </div>
                  {tags.length > 0 && (
                    <div className="flex flex-wrap gap-1.5 mb-2">
                      {tags.map((tag) => (
                        <span
                          key={tag}
                          className="inline-flex items-center gap-1 h-7 pl-2.5 pr-1 rounded-full bg-panel border border-line text-xs font-medium text-ink"
                        >
                          {tag}
                          <button
                            type="button"
                            onClick={() => setTags((prev) => prev.filter((t) => t !== tag))}
                            aria-label={`Remove tag ${tag}`}
                            className="inline-flex items-center justify-center w-5 h-5 rounded-full text-muted hover:text-ink hover:bg-card transition cursor-pointer"
                          >
                            <X className="w-3 h-3" />
                          </button>
                        </span>
                      ))}
                    </div>
                  )}
                  <div className="flex items-center gap-2">
                    <input
                      id="note-tags"
                      type="text"
                      value={tagInput}
                      onChange={(e) => setTagInput(e.target.value)}
                      onKeyDown={handleTagKeyDown}
                      placeholder="Add a tag and press Enter..."
                      className="flex-1 h-9 px-3 text-sm bg-card border border-line rounded-lg text-ink placeholder:text-muted/70 focus:outline-none focus:border-accent focus:ring-2 focus:ring-accent/15 transition"
                    />
                    <button
                      type="button"
                      onClick={addTag}
                      disabled={!tagInput.trim()}
                      className="inline-flex items-center justify-center gap-1 h-9 px-3 text-sm font-medium text-ink bg-card border border-line hover:bg-panel rounded-lg transition cursor-pointer disabled:opacity-50"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      Add
                    </button>
                  </div>
                </div>

                <div>
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-muted mb-2">
                    Content
                  </p>
                  <ReactQuill
                    theme="snow"
                    value={content}
                    onChange={setContent}
                    modules={editorModules}
                    placeholder="Write your note here..."
                    className="quill-editor"
                  />
                </div>
              </div>

              {editorError && (
                <div
                  role="alert"
                  aria-live="assertive"
                  className="mx-5 sm:mx-6 mb-3 flex items-start gap-2 rounded-lg border border-danger/25 bg-danger-soft px-3.5 py-2.5 text-sm font-medium text-danger"
                >
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{editorError}</span>
                </div>
              )}

              <div className="px-5 sm:px-6 py-4 border-t border-line flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-panel/60">
                <div className="flex flex-wrap items-center gap-2 text-[11px] font-medium text-muted">
                  {hasDraft && (
                    <span className="inline-flex items-center gap-1.5 h-7 px-2.5 rounded-full bg-card border border-line text-ink">
                      <span className="w-1.5 h-1.5 rounded-full bg-accent" />
                      Draft saved
                    </span>
                  )}
                  <span className="inline-flex items-center h-7 px-2.5 rounded-full bg-card border border-line">
                    {wordCount} {wordCount === 1 ? 'word' : 'words'} · {charCount}{' '}
                    {charCount === 1 ? 'char' : 'chars'}
                  </span>
                </div>

                <div className="flex items-center justify-end gap-2">
                  <button
                    type="button"
                    onClick={closeEditor}
                    disabled={isSubmitting}
                    className="inline-flex items-center justify-center h-10 px-4 text-sm font-medium text-ink bg-card border border-line hover:bg-canvas rounded-lg transition cursor-pointer disabled:opacity-60"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={isSubmitting}
                    className="inline-flex items-center justify-center gap-1.5 h-10 px-5 text-sm font-medium bg-ink text-canvas hover:opacity-90 rounded-lg transition cursor-pointer disabled:opacity-60"
                  >
                    {editId ? <Save className="w-4 h-4" /> : <Plus className="w-4 h-4" />}
                    {isSubmitting ? 'Saving...' : editId ? 'Update note' : 'Save note'}
                  </button>
                </div>
              </div>
            </form>
          </div>
        </div>,
        document.body
      )}

      {showProfile && (
        <ProfileModal
          user={user}
          notesCount={notes.length}
          onClose={() => setShowProfile(false)}
          onLogout={handleLogout}
        />
      )}

      {deleteTarget && (
        <ConfirmModal
          title={deleteTarget.permanent ? 'Delete Permanently' : 'Move to Trash'}
          message={
            deleteTarget.permanent
              ? 'Are you sure you want to permanently delete this note? This action cannot be undone.'
              : 'This note will be moved to Trash. You can restore it later.'
          }
          confirmText={deleteTarget.permanent ? 'Delete forever' : 'Move to Trash'}
          onConfirm={confirmDelete}
          onCancel={() => setDeleteTarget(null)}
        />
      )}
    </div>
  );
};

export default Dashboard;
