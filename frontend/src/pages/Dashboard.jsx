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
    return { title: saved?.title || '', content: saved?.content || '' };
  } catch {
    return { title: '', content: '' };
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
  const [title, setTitle] = useState(() => readDraft(draftKey).title);
  const [content, setContent] = useState(() => readDraft(draftKey).content);
  const [editId, setEditId] = useState(null);
  const [isEditorOpen, setIsEditorOpen] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [sortOrder, setSortOrder] = useState('newest');
  const [viewMode, setViewMode] = useState(
    () => localStorage.getItem('notesViewMode') || 'grid'
  );
  const [sortOpen, setSortOpen] = useState(false);
  const [showProfile, setShowProfile] = useState(false);
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [deleteTargetId, setDeleteTargetId] = useState(null);
  const fileInputRef = useRef(null);
  const searchInputRef = useRef(null);
  const notesVersionRef = useRef(0);
  const editorDialogRef = useFocusTrap(isEditorOpen);

  const navigate = useNavigate();
  const toast = useToast();

  const fetchNotes = async () => {
    if (!ensureSession(session)) return;
    const versionAtStart = notesVersionRef.current;
    try {
      const res = await api.get('/notes');
      if (!ensureSession(session)) return;
      if (notesVersionRef.current === versionAtStart) {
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

  useEffect(() => {
    const token = localStorage.getItem('token');
    if (!token) {
      navigate('/login');
      return undefined;
    }

    fetchNotes().catch(console.error);

    const apiUrl = import.meta.env.VITE_API_URL || 'http://localhost:5000/api';
    const socketUrl = apiUrl.replace(/\/api\/?$/, '');
    const socket = io(socketUrl, {
      auth: { token },
    });

    socket.on('connect', () => {
      fetchNotes().catch(console.error);
    });

    socket.on('note:created', (newNote) => {
      if (!ensureSession(session)) return;
      notesVersionRef.current += 1;
      setNotes((prev) =>
        prev.some((n) => n._id === newNote._id) ? prev : [newNote, ...prev]
      );
    });

    socket.on('note:updated', (updatedNote) => {
      if (!ensureSession(session)) return;
      notesVersionRef.current += 1;
      setNotes((prev) =>
        prev.map((n) => (n._id === updatedNote._id ? updatedNote : n))
      );
    });

    socket.on('note:deleted', (deletedId) => {
      if (!ensureSession(session)) return;
      notesVersionRef.current += 1;
      setNotes((prev) => prev.filter((n) => n._id !== deletedId));
      setEditId((current) => {
        if (current !== deletedId) return current;
        const draft = readDraft(draftKey);
        setTitle(draft.title);
        setContent(draft.content);
        setIsEditorOpen(false);
        return null;
      });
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
    if (title.trim() || !isNoteContentEmpty(content)) {
      localStorage.setItem(draftKey, JSON.stringify({ title, content }));
    } else {
      localStorage.removeItem(draftKey);
    }
  }, [title, content, editId, draftKey]);

  useEffect(() => {
    localStorage.setItem('notesViewMode', viewMode);
  }, [viewMode]);

  const openCreateEditor = () => {
    if (editId) {
      const draft = readDraft(draftKey);
      setEditId(null);
      setTitle(draft.title);
      setContent(draft.content);
    }
    setSidebarOpen(false);
    setIsEditorOpen(true);
  };

  const closeEditor = () => {
    setIsEditorOpen(false);
    if (editId) {
      const draft = readDraft(draftKey);
      setEditId(null);
      setTitle(draft.title);
      setContent(draft.content);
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
  }, [isEditorOpen, editId]);

  const handleSubmit = async (e) => {
    e.preventDefault();

    if (isNoteContentEmpty(content)) {
      toast.error('Note content cannot be empty');
      return;
    }

    setIsSubmitting(true);
    if (!ensureSession(session)) {
      setIsSubmitting(false);
      return;
    }

    if (editId && !/^[0-9a-fA-F]{24}$/.test(editId)) {
      toast.error('Invalid Note ID');
      setIsSubmitting(false);
      return;
    }

    try {
      if (editId) {
        await api.put(`/notes/${encodeURIComponent(editId)}`, { title, content });
        toast.updated('Your note has been updated successfully.');
      } else {
        await api.post('/notes', { title, content });
        toast.success('Your new note has been saved successfully.');
      }
      setTitle('');
      setContent('');
      setEditId(null);
      setIsEditorOpen(false);
      localStorage.removeItem(draftKey);
      fetchNotes().catch(console.error);
    } catch {
      toast.error(editId ? 'Failed to update note' : 'Failed to create note');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleEditClick = (note) => {
    setEditId(note._id);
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
    setSidebarOpen(false);
    setIsEditorOpen(true);
  };

  const handleDelete = (id) => {
    if (!/^[0-9a-fA-F]{24}$/.test(id)) {
      toast.error('Invalid Note ID');
      return;
    }
    setDeleteTargetId(id);
  };

  const confirmDelete = async () => {
    const id = deleteTargetId;
    setDeleteTargetId(null);
    if (!id) return;
    if (!ensureSession(session)) return;

    try {
      await api.delete(`/notes/${encodeURIComponent(id)}`);
      if (editId === id) {
        closeEditor();
      }
      await fetchNotes().catch(console.error);
      toast.deleted('Your note has been deleted permanently.');
      window.setTimeout(() => {
        if (document.activeElement === document.body) {
          searchInputRef.current?.focus();
        }
      }, 0);
    } catch {
      toast.error('Failed to delete note');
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
    const data = notes.map(({ title: noteTitle, content: noteContent, createdAt }) => ({
      title: noteTitle,
      content: noteContent,
      createdAt,
    }));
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
        if (hasTitle && (hasValidContent || isLegacyEmpty)) {
          await api.post('/notes', {
            title: item.title.trim(),
            content: hasValidContent ? item.content : '<p>No content</p>',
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
  const hasDraft = Boolean(!editId && (title.trim() || !isNoteContentEmpty(content)));

  const filteredNotes = notes
    .filter((note) => {
      const q = searchQuery.trim().toLowerCase();
      if (!q) return true;
      const titleMatch = (note.title || '').toLowerCase().includes(q);
      const contentMatch = getPlainText(note.content || '').toLowerCase().includes(q);
      return titleMatch || contentMatch;
    })
    .sort((a, b) => {
      const dateA = new Date(a.createdAt || 0).getTime();
      const dateB = new Date(b.createdAt || 0).getTime();
      return sortOrder === 'newest' ? dateB - dateA : dateA - dateB;
    });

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
            <div className="flex items-center justify-between px-3 h-9 rounded-lg bg-card border border-line text-ink text-sm font-medium">
              <span className="inline-flex items-center gap-2.5">
                <FileText className="w-4 h-4 text-accent" />
                All Notes
              </span>
              <span className="text-[11px] px-1.5 py-0.5 rounded-md bg-panel text-muted">
                {notes.length}
              </span>
            </div>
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
                    My Notes
                  </h1>
                  <p className="text-xs text-muted">
                    {filteredNotes.length} {filteredNotes.length === 1 ? 'note' : 'notes'}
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
                  placeholder="Search notes..."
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
            {filteredNotes.length === 0 ? (
              <div className="bg-card rounded-xl border border-dashed border-line px-6 py-16 text-center">
                <div className="w-11 h-11 mx-auto rounded-full bg-panel text-muted flex items-center justify-center mb-3">
                  <FileText className="w-5 h-5" />
                </div>
                <p className="text-sm font-medium text-ink">
                  {notes.length === 0 ? 'No notes yet' : 'No notes match your search'}
                </p>
                <p className="text-sm text-muted mt-1">
                  {notes.length === 0
                    ? 'Create your first note to get started.'
                    : 'Try a different keyword or clear the search.'}
                </p>
                {notes.length === 0 && (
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
                {filteredNotes.map((note) => {
                  const plainText = getPlainText(note.content || '').trim();
                  const noteWordCount = plainText ? plainText.split(/\s+/).length : 0;
                  const listButtonClass = viewMode === 'list' ? 'sm:w-full sm:justify-start' : '';
                  return (
                    <article
                      key={note._id}
                      className={`note-card group bg-card rounded-[22px] border border-line ${
                        viewMode === 'list'
                          ? 'flex flex-col sm:flex-row gap-4 sm:gap-6 p-5 sm:p-6'
                          : 'flex flex-col p-5 sm:p-6'
                      }`}
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex items-start gap-3.5">
                          <div className="note-icon w-11 h-11 rounded-2xl flex items-center justify-center shrink-0">
                            <NotebookPen className="w-5 h-5" strokeWidth={1.9} />
                          </div>
                          <div className="min-w-0 flex-1 pt-0.5">
                            <h3
                              title={note.title}
                              className="text-[17px] font-semibold text-ink leading-snug tracking-[-0.01em] break-words"
                            >
                              {note.title}
                            </h3>
                            {(note.updatedAt || note.createdAt) && (
                              <p className="inline-flex items-center gap-1.5 text-xs text-muted mt-1.5">
                                <Clock className="w-3.5 h-3.5" />
                                {formatTimestamp(note.updatedAt || note.createdAt)}
                              </p>
                            )}
                          </div>
                        </div>

                        <div
                          className="note-content text-sm leading-7 break-words mt-4"
                          dangerouslySetInnerHTML={{
                            __html: formatNoteContent(note.content),
                          }}
                        />
                      </div>

                      <div
                        className={`no-print flex items-center gap-2 ${
                          viewMode === 'list'
                            ? 'shrink-0 justify-end pt-4 border-t border-line sm:justify-start sm:pt-0 sm:border-t-0 sm:border-l sm:pl-5 sm:flex-col sm:items-stretch sm:w-32'
                            : 'mt-5 pt-4 border-t border-line/80 justify-between'
                        }`}
                      >
                        {viewMode === 'grid' && (
                          <span className="inline-flex items-center h-7 px-2.5 rounded-full bg-canvas border border-line text-[11px] font-medium text-muted">
                            {noteWordCount} {noteWordCount === 1 ? 'word' : 'words'}
                          </span>
                        )}
                        <div
                          className={`flex items-center gap-1 ${
                            viewMode === 'list' ? 'sm:flex-col sm:items-stretch' : ''
                          }`}
                        >
                          <button
                            type="button"
                            onClick={() => handleEditClick(note)}
                            className={`${cardActionClass} bg-accent-soft text-accent hover:opacity-80 ${listButtonClass}`}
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
                            aria-label="Delete note"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                            Delete
                          </button>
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
                aria-label="Close editor"
                className="inline-flex items-center justify-center w-8 h-8 text-muted hover:text-ink hover:bg-panel rounded-lg transition cursor-pointer shrink-0"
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
                    className="inline-flex items-center justify-center h-10 px-4 text-sm font-medium text-ink bg-card border border-line hover:bg-canvas rounded-lg transition cursor-pointer"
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

      {deleteTargetId && (
        <ConfirmModal
          title="Delete Note"
          message="Are you sure you want to delete this note? This action cannot be undone."
          confirmText="Delete"
          onConfirm={confirmDelete}
          onCancel={() => setDeleteTargetId(null)}
        />
      )}
    </div>
  );
};

export default Dashboard;
