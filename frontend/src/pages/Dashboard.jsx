import { useState, useEffect, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import 'react-quill-new/dist/quill.snow.css';
import DOMPurify from 'dompurify';
import { io } from 'socket.io-client';
import {
  Search,
  Trash2,
  Plus,
  X,
  LayoutGrid,
  List,
  Menu,
  FileText,
  ArrowUpDown,
  Check,
  ChevronDown,
  RotateCcw,
  AlertCircle,
} from 'lucide-react';
import api from '../services/api';
import { exportNotePdf, exportNotesPdf } from '../utils/pdf';
import {
  htmlPattern,
  sortOptions,
  MAX_TAGS,
  MAX_TAG_LENGTH,
  getColorOption,
  mergeTags,
  isNoteContentEmpty,
  formatNoteContent,
  escapeHtml,
  getPlainText,
  readStoredUser,
  isSameSession,
  ensureSession,
  readDraft,
} from '../utils/noteHelpers';
import Sidebar from '../components/Sidebar';
import NoteCard from '../components/NoteCard';
import NoteEditorModal from '../components/NoteEditorModal';
import ProfileModal from '../components/ProfileModal';
import ConfirmModal from '../components/ConfirmModal';
import ThemeToggle from '../components/ThemeToggle';
import { useToast } from '../components/Toast';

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
  const notesRequestRef = useRef(0);
  const trashVersionRef = useRef(0);
  const trashRequestRef = useRef(0);
  const noteVersionsRef = useRef(new Map());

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
    notesRequestRef.current += 1;
    const requestId = notesRequestRef.current;
    const versionAtStart = notesVersionRef.current;
    try {
      const res = await api.get('/notes');
      if (!ensureSession(session)) return;
      if (requestId !== notesRequestRef.current) return;
      if (notesVersionRef.current === versionAtStart) {
        recordNoteVersions(res.data);
        setNotes(res.data);
      } else {
        await fetchNotes();
      }
    } catch (error) {
      if (requestId !== notesRequestRef.current) return;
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
      if (!ensureSession(session) || isStaleNote(newNote)) return;
      recordNoteVersion(newNote);
      notesVersionRef.current += 1;
      setNotes((prev) =>
        prev.some((n) => n._id === newNote._id) ? prev : [newNote, ...prev]
      );
    });

    socket.on('note:updated', (updatedNote) => {
      if (!ensureSession(session) || isStaleNote(updatedNote)) return;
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
      if (!ensureSession(session) || isStaleNote(trashedNote)) return;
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
      if (!ensureSession(session) || isStaleNote(restoredNote)) return;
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
      const safeDraft = {
        title: typeof title === 'string' ? title.trim().slice(0, 200) : '',
        content: typeof content === 'string' ? DOMPurify.sanitize(content) : '',
        tags: Array.isArray(tags)
          ? tags
              .filter((tag) => typeof tag === 'string')
              .map((tag) => tag.trim().slice(0, MAX_TAG_LENGTH))
              .filter(Boolean)
              .slice(0, MAX_TAGS)
          : [],
        colorLabel: getColorOption(colorLabel).value,
      };
      localStorage.setItem(draftKey, JSON.stringify(safeDraft));
    } else {
      localStorage.removeItem(draftKey);
    }
  }, [title, content, tags, colorLabel, editId, draftKey]);

  useEffect(() => {
    const safeMode = viewMode === 'list' ? 'list' : 'grid';
    localStorage.setItem('notesViewMode', safeMode);
  }, [viewMode]);

  useEffect(() => {
    if (!sortOpen) return undefined;
    const handleKeyDown = (e) => {
      if (e.key === 'Escape') setSortOpen(false);
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [sortOpen]);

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
        .map((line) => `<p>${escapeHtml(line)}</p>`)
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
    if (!target || !ensureSession(session)) return;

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
        noteVersionsRef.current.set(id, Infinity);
        if (versionsChanged()) {
          toast.deleted('Your note has been deleted permanently.');
          await reconcileLists();
        } else {
          notesVersionRef.current += 1;
          trashVersionRef.current += 1;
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
    setEditorError(result.error || '');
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

  return (
    <div className="min-h-screen bg-canvas flex transition-colors">
      <Sidebar
        user={user}
        notesCount={notes.length}
        trashCount={trashedNotes.length}
        isTrashView={isTrashView}
        sidebarOpen={sidebarOpen}
        onCloseSidebar={() => setSidebarOpen(false)}
        onNewNote={openCreateEditor}
        onSwitchView={switchView}
        onExportPDF={handleExportPDF}
        onExportWord={handleExportWord}
        onExportJSON={handleExport}
        onImportClick={() => fileInputRef.current?.click()}
        fileInputRef={fileInputRef}
        onImport={handleImport}
        onOpenProfile={() => setShowProfile(true)}
        onLogout={handleLogout}
      />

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
                  <div className="relative">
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
                        <button
                          type="button"
                          aria-label="Close sort menu"
                          tabIndex={-1}
                          className="fixed inset-0 z-10 cursor-default"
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
                {visibleNotes.map((note) => (
                  <NoteCard
                    key={note._id}
                    note={note}
                    viewMode={viewMode}
                    isTrashView={isTrashView}
                    isPinning={pinningId === note._id}
                    onTogglePin={handleTogglePin}
                    onEdit={handleEditClick}
                    onExportPDF={handleExportSinglePDF}
                    onDelete={handleDelete}
                    onRestore={handleRestore}
                    onPermanentDelete={handlePermanentDelete}
                  />
                ))}
              </div>
            )}
          </section>
        </main>
      </div>

      <NoteEditorModal
        isOpen={isEditorOpen}
        editId={editId}
        title={title}
        content={content}
        tags={tags}
        tagInput={tagInput}
        colorLabel={colorLabel}
        editorError={editorError}
        isSubmitting={isSubmitting}
        hasDraft={hasDraft}
        wordCount={wordCount}
        charCount={charCount}
        onTitleChange={setTitle}
        onContentChange={setContent}
        onColorChange={setColorLabel}
        onTagInputChange={setTagInput}
        onTagKeyDown={handleTagKeyDown}
        onAddTag={addTag}
        onRemoveTag={(tag) => setTags((prev) => prev.filter((t) => t !== tag))}
        onSubmit={handleSubmit}
        onClose={closeEditor}
      />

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
