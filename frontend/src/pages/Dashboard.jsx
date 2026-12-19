import { useState, useEffect, useRef } from 'react';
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
} from 'lucide-react';
import api from '../services/api';
import ProfileModal from '../components/ProfileModal';
import ConfirmModal from '../components/ConfirmModal';
import ThemeToggle from '../components/ThemeToggle';
import { useToast } from '../components/Toast';

const htmlPattern = /^<(p|h[1-6]|ul|ol|blockquote)\b[^>]*>[\s\S]*$/i;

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
    return DOMPurify.sanitize(content);
  }
  const escaped = content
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

const getDraftKey = () => {
  try {
    const storedUser = JSON.parse(localStorage.getItem('user') || 'null');
    return storedUser?.id ? `noteDraft_${storedUser.id}` : 'noteDraft';
  } catch {
    return 'noteDraft';
  }
};

const Dashboard = () => {
  const draftKey = getDraftKey();
  const [notes, setNotes] = useState([]);
  const [title, setTitle] = useState(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(getDraftKey()) || 'null');
      return saved?.title || '';
    } catch {
      return '';
    }
  });
  const [content, setContent] = useState(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(getDraftKey()) || 'null');
      return saved?.content || '';
    } catch {
      return '';
    }
  });
  const [editId, setEditId] = useState(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [sortOrder, setSortOrder] = useState('newest');
  const [viewMode, setViewMode] = useState(
    () => localStorage.getItem('notesViewMode') || 'grid'
  );
  const [showProfile, setShowProfile] = useState(false);
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [deleteTargetId, setDeleteTargetId] = useState(null);
  const fileInputRef = useRef(null);
  const notesVersionRef = useRef(0);

  const navigate = useNavigate();
  const toast = useToast();
  const user = JSON.parse(localStorage.getItem('user'));

  const fetchNotes = async () => {
    const versionAtStart = notesVersionRef.current;
    try {
      const res = await api.get('/notes');
      if (notesVersionRef.current === versionAtStart) {
        setNotes(res.data);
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

    // eslint-disable-next-line react-hooks/set-state-in-effect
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
      notesVersionRef.current += 1;
      setNotes((prev) =>
        prev.some((n) => n._id === newNote._id) ? prev : [newNote, ...prev]
      );
    });

    socket.on('note:updated', (updatedNote) => {
      notesVersionRef.current += 1;
      setNotes((prev) =>
        prev.map((n) => (n._id === updatedNote._id ? updatedNote : n))
      );
    });

    socket.on('note:deleted', (deletedId) => {
      notesVersionRef.current += 1;
      setNotes((prev) => prev.filter((n) => n._id !== deletedId));
      setEditId((current) => {
        if (current === deletedId) {
          setTitle('');
          setContent('');
          return null;
        }
        return current;
      });
    });

    return () => {
      socket.disconnect();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [navigate]);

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

  const handleSubmit = async (e) => {
    e.preventDefault();

    if (isNoteContentEmpty(content)) {
      toast.error('Note content cannot be empty');
      return;
    }

    setIsSubmitting(true);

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
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleCancelEdit = () => {
    setEditId(null);
    setTitle('');
    setContent('');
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

    try {
      await api.delete(`/notes/${encodeURIComponent(id)}`);
      if (editId === id) {
        handleCancelEdit();
      }
      fetchNotes().catch(console.error);
      toast.deleted('Your note has been deleted permanently.');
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

  const handleExportPDF = () => {
    window.print();
  };

  const handleExportSingleWord = (note) => {
    const safeTitle = escapeHtml(note.title || 'Untitled');
    const docHtml = `<html><head><meta charset="utf-8"></head><body><h2>${safeTitle}</h2><div>${formatNoteContent(note.content)}</div></body></html>`;
    const blob = new Blob([docHtml], { type: 'application/msword' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    const safeName = (note.title || 'note').replace(/[^a-z0-9-_]/gi, '_');
    link.download = `${safeName}.doc`;
    link.click();
    URL.revokeObjectURL(url);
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

  const handleExportFormat = (e) => {
    const format = e.target.value;
    if (!format) return;
    if (format === 'pdf') handleExportPDF();
    else if (format === 'word') handleExportWord();
    else if (format === 'json') handleExport();
    e.target.value = '';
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
        if (typeof item?.title === 'string' && item.title.trim() && !isNoteContentEmpty(item.content)) {
          await api.post('/notes', { title: item.title.trim(), content: item.content });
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

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 flex transition-colors">
      {sidebarOpen && (
        <div
          className="no-print fixed inset-0 z-30 bg-slate-900/40 lg:hidden"
          onClick={() => setSidebarOpen(false)}
        />
      )}

      <aside
        className={`no-print fixed lg:sticky top-0 left-0 z-40 h-screen w-64 shrink-0 bg-white dark:bg-slate-900 border-r border-slate-200 dark:border-slate-800 flex flex-col justify-between p-4 transition-transform duration-200 ${
          sidebarOpen ? 'translate-x-0' : '-translate-x-full lg:translate-x-0'
        }`}
      >
        <div className="space-y-6">
          <div className="flex items-center justify-between px-2">
            <div className="flex items-center gap-2.5">
              <div className="w-9 h-9 rounded-xl bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 flex items-center justify-center shrink-0">
                <NotebookPen className="w-5 h-5" />
              </div>
              <span className="text-base font-semibold text-slate-900 dark:text-slate-100">
                Notes App
              </span>
            </div>
            <button
              type="button"
              onClick={() => setSidebarOpen(false)}
              aria-label="Close sidebar"
              className="lg:hidden p-1 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          <button
            type="button"
            onClick={() => {
              handleCancelEdit();
              setSidebarOpen(false);
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
            className="w-full inline-flex items-center justify-center gap-2 py-2.5 px-4 text-sm font-medium text-white dark:text-slate-900 bg-slate-900 dark:bg-slate-100 hover:bg-slate-800 dark:hover:bg-white rounded-xl transition cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            New Note
          </button>

          <nav className="space-y-1">
            <p className="px-3 text-xs font-medium text-slate-400 uppercase tracking-wider mb-2">
              Workspace
            </p>
            <div className="flex items-center justify-between px-3 py-2 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-900 dark:text-slate-100 text-sm font-medium">
              <span className="inline-flex items-center gap-2.5">
                <FileText className="w-4 h-4" />
                All Notes
              </span>
              <span className="text-xs px-2 py-0.5 rounded-full bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-700">
                {notes.length}
              </span>
            </div>
          </nav>

          <div className="space-y-2">
            <p className="px-3 text-xs font-medium text-slate-400 uppercase tracking-wider">
              Data
            </p>
            <select
              defaultValue=""
              onChange={handleExportFormat}
              aria-label="Export notes"
              className="w-full px-3 py-2 text-sm bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-700 dark:text-slate-200 focus:outline-none focus:border-slate-400 cursor-pointer"
            >
              <option value="" disabled>
                Export Notes...
              </option>
              <option value="pdf">Export as PDF</option>
              <option value="word">Export as Word (.doc)</option>
              <option value="json">Export as JSON</option>
            </select>
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="w-full inline-flex items-center justify-center gap-2 px-3 py-2 text-sm font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-700 rounded-lg transition cursor-pointer"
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

        <div className="pt-4 border-t border-slate-200 dark:border-slate-800 space-y-3">
          <div className="flex items-center justify-between gap-2 px-2">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-9 h-9 rounded-full bg-slate-200 dark:bg-slate-700 text-slate-800 dark:text-slate-100 text-sm font-semibold flex items-center justify-center shrink-0">
                {userInitial}
              </div>
              <div className="min-w-0">
                <p className="text-sm font-medium text-slate-900 dark:text-slate-100 truncate">
                  {user?.name || 'User'}
                </p>
                <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                  {user?.email || ''}
                </p>
              </div>
            </div>
            <ThemeToggle />
          </div>

          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => {
                setShowProfile(true);
                setSidebarOpen(false);
              }}
              className="inline-flex items-center justify-center gap-1.5 px-2.5 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 rounded-lg transition cursor-pointer"
            >
              <User className="w-3.5 h-3.5" />
              Profile
            </button>
            <button
              type="button"
              onClick={handleLogout}
              className="inline-flex items-center justify-center gap-1.5 px-2.5 py-2 text-xs font-medium text-red-600 dark:text-red-400 bg-red-50 dark:bg-red-950/50 hover:bg-red-100 dark:hover:bg-red-900/50 rounded-lg transition cursor-pointer"
            >
              <LogOut className="w-3.5 h-3.5" />
              Logout
            </button>
          </div>
        </div>
      </aside>

      <div className="flex-1 min-w-0 flex flex-col">
        <header className="no-print sticky top-0 z-20 bg-white/90 dark:bg-slate-900/90 backdrop-blur border-b border-slate-200 dark:border-slate-800">
          <div className="px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <button
                type="button"
                onClick={() => setSidebarOpen(true)}
                aria-label="Open sidebar"
                className="lg:hidden p-2 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg cursor-pointer"
              >
                <Menu className="w-5 h-5" />
              </button>
              <h1 className="text-base sm:text-lg font-semibold text-slate-900 dark:text-slate-100 truncate">
                My Notes
                <span className="ml-2 inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300">
                  {filteredNotes.length}
                </span>
              </h1>
            </div>

            <div className="flex items-center gap-2">
              <div className="relative hidden sm:block">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  placeholder="Search notes..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="w-48 md:w-64 pl-9 pr-3 py-1.5 text-sm bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:bg-white dark:focus:bg-slate-900 focus:border-slate-400 transition"
                />
              </div>

              <select
                value={sortOrder}
                onChange={(e) => setSortOrder(e.target.value)}
                aria-label="Sort notes"
                className="px-2.5 py-1.5 text-sm bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-700 dark:text-slate-200 focus:outline-none cursor-pointer"
              >
                <option value="newest">Newest</option>
                <option value="oldest">Oldest</option>
              </select>

              <div className="inline-flex rounded-lg border border-slate-200 dark:border-slate-700 overflow-hidden">
                <button
                  type="button"
                  onClick={() => setViewMode('grid')}
                  aria-label="Grid view"
                  className={`p-1.5 transition cursor-pointer ${
                    viewMode === 'grid'
                      ? 'bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900'
                      : 'bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-700'
                  }`}
                >
                  <LayoutGrid className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => setViewMode('list')}
                  aria-label="List view"
                  className={`p-1.5 transition cursor-pointer ${
                    viewMode === 'list'
                      ? 'bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900'
                      : 'bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-700'
                  }`}
                >
                  <List className="w-4 h-4" />
                </button>
              </div>
            </div>
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-6 lg:p-8 space-y-6 max-w-6xl w-full mx-auto">
          <div className="no-print sm:hidden relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              placeholder="Search notes..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full pl-9 pr-3 py-2 text-sm bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none"
            />
          </div>

          <section className="no-print bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm p-5 sm:p-6">
            <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100 mb-4">
              {editId ? 'Edit Note' : 'Create New Note'}
            </h2>

            <form onSubmit={handleSubmit} className="space-y-4">
              <input
                type="text"
                placeholder="Note Title"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                required
                className="w-full px-3.5 py-2.5 text-sm bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-slate-900/10 focus:border-slate-400 transition"
              />

              <div>
                <ReactQuill
                  theme="snow"
                  value={content}
                  onChange={setContent}
                  placeholder="Write your note here..."
                  className="quill-editor"
                />
                <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400 mt-1.5">
                  <span>{!editId && (title.trim() || !isNoteContentEmpty(content)) ? 'Draft saved' : ''}</span>
                  <span>
                    {wordCount} {wordCount === 1 ? 'word' : 'words'} · {charCount} {charCount === 1 ? 'char' : 'chars'}
                  </span>
                </div>
              </div>

              <div className="flex items-center gap-2.5">
                <button
                  type="submit"
                  disabled={isSubmitting}
                  className={`inline-flex items-center justify-center gap-1.5 py-2 px-5 text-sm font-medium rounded-lg transition cursor-pointer disabled:opacity-60 ${
                    editId
                      ? 'bg-amber-500 hover:bg-amber-600 text-white'
                      : 'bg-slate-900 dark:bg-slate-100 hover:bg-slate-800 dark:hover:bg-white text-white dark:text-slate-900'
                  }`}
                >
                  {editId ? <Save className="w-4 h-4" /> : <Plus className="w-4 h-4" />}
                  {isSubmitting ? 'Saving...' : editId ? 'Update Note' : 'Save Note'}
                </button>

                {editId && (
                  <button
                    type="button"
                    onClick={handleCancelEdit}
                    className="inline-flex items-center gap-1.5 py-2 px-4 text-sm font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-700 rounded-lg transition cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                    Cancel
                  </button>
                )}
              </div>
            </form>
          </section>

          <section>
            {filteredNotes.length === 0 ? (
              <div className="bg-white dark:bg-slate-900 rounded-2xl border border-dashed border-slate-300 dark:border-slate-700 p-12 text-center">
                <p className="text-sm text-slate-500 dark:text-slate-400">
                  No notes found. Create your first note!
                </p>
              </div>
            ) : (
              <div
                className={
                  viewMode === 'grid'
                    ? 'notes-grid grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4'
                    : 'notes-grid grid grid-cols-1 gap-3'
                }
              >
                {filteredNotes.map((note) => (
                  <article
                    key={note._id}
                    className="note-card bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-5 shadow-xs hover:shadow-md hover:border-slate-300 dark:hover:border-slate-700 transition flex flex-col justify-between gap-4"
                  >
                    <div>
                      <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100 mb-2 break-words">
                        {note.title}
                      </h3>
                      <div
                        className="note-content text-sm text-slate-600 dark:text-slate-300 leading-relaxed break-words max-h-44 overflow-y-auto"
                        dangerouslySetInnerHTML={{
                          __html: formatNoteContent(note.content),
                        }}
                      />
                      {(note.updatedAt || note.createdAt) && (
                        <p className="inline-flex items-center gap-1 text-xs text-slate-400 dark:text-slate-500 mt-3">
                          <Clock className="w-3.5 h-3.5" />
                          {formatTimestamp(note.updatedAt || note.createdAt)}
                        </p>
                      )}
                    </div>

                    <div className="no-print flex items-center gap-2 pt-3 border-t border-slate-100 dark:border-slate-800">
                      <button
                        type="button"
                        onClick={() => handleEditClick(note)}
                        className="flex-1 inline-flex items-center justify-center gap-1 py-1.5 px-2.5 text-xs font-medium text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 rounded-lg transition cursor-pointer"
                      >
                        <Pencil className="w-3.5 h-3.5" />
                        Edit
                      </button>
                      <button
                        type="button"
                        onClick={() => handleExportSingleWord(note)}
                        className="flex-1 inline-flex items-center justify-center gap-1 py-1.5 px-2.5 text-xs font-medium text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 rounded-lg transition cursor-pointer"
                      >
                        <Download className="w-3.5 h-3.5" />
                        Export
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDelete(note._id)}
                        className="inline-flex items-center justify-center gap-1 py-1.5 px-2.5 text-xs font-medium text-red-600 dark:text-red-400 bg-red-50 dark:bg-red-950/50 hover:bg-red-100 dark:hover:bg-red-900/50 rounded-lg transition cursor-pointer"
                        aria-label="Delete note"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        Delete
                      </button>
                    </div>
                  </article>
                ))}
              </div>
            )}
          </section>
        </main>
      </div>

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
