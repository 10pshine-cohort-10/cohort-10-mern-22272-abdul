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
} from 'lucide-react';
import api from '../services/api';
import ProfileModal from '../components/ProfileModal';

const htmlPattern = /^<(p|h[1-6]|ul|ol|blockquote)\b[^>]*>[\s\S]*$/i;

const isNoteContentEmpty = (value) => {
  if (typeof value !== 'string' || !value.trim()) return true;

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
    .replace(/&#xa0;/gi, ' ');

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

const Dashboard = () => {
  const [notes, setNotes] = useState([]);
  const [title, setTitle] = useState('');
  const [content, setContent] = useState('');
  const [editId, setEditId] = useState(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [sortOrder, setSortOrder] = useState('newest');
  const [showProfile, setShowProfile] = useState(false);
  const fileInputRef = useRef(null);

  const navigate = useNavigate();
  const user = JSON.parse(localStorage.getItem('user'));

  const fetchNotes = async () => {
    try {
      const res = await api.get('/notes');
      setNotes(res.data);
    } catch (error) {
      if (error.response?.status === 401 || error.response?.status === 403) {
        localStorage.removeItem('token');
        navigate('/login');
        window.location.reload();
      } else {
        alert('Failed to load notes. Please check your connection.');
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

    socket.on('note:created', (newNote) => {
      setNotes((prev) =>
        prev.some((n) => n._id === newNote._id) ? prev : [newNote, ...prev]
      );
    });

    socket.on('note:updated', (updatedNote) => {
      setNotes((prev) =>
        prev.map((n) => (n._id === updatedNote._id ? updatedNote : n))
      );
    });

    socket.on('note:deleted', (deletedId) => {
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

  const handleSubmit = async (e) => {
    e.preventDefault();

    if (isNoteContentEmpty(content)) {
      alert('Note content cannot be empty');
      return;
    }

    setIsSubmitting(true);

    if (editId && !/^[0-9a-fA-F]{24}$/.test(editId)) {
      alert('Invalid Note ID');
      setIsSubmitting(false);
      return;
    }

    try {
      if (editId) {
        await api.put(`/notes/${encodeURIComponent(editId)}`, { title, content });
      } else {
        await api.post('/notes', { title, content });
      }
      setTitle('');
      setContent('');
      setEditId(null);
      fetchNotes().catch(console.error);
    } catch {
      alert(editId ? 'Failed to update note' : 'Failed to create note');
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
        .map((line) => `<p>${line}</p>`)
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

  const handleDelete = async (id) => {
    if (!window.confirm('Are you sure you want to delete this note?')) return;

    if (!/^[0-9a-fA-F]{24}$/.test(id)) {
      alert('Invalid Note ID');
      return;
    }

    try {
      await api.delete(`/notes/${encodeURIComponent(id)}`);
      if (editId === id) {
        handleCancelEdit();
      }
      fetchNotes().catch(console.error);
    } catch {
      alert('Failed to delete note');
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
    const docHtml = `<html><head><meta charset="utf-8"></head><body><h2>${note.title || 'Untitled'}</h2><div>${formatNoteContent(note.content)}</div></body></html>`;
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
          `<h2>${n.title || 'Untitled'}</h2><div>${formatNoteContent(n.content)}</div><hr/>`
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
        alert('Invalid file format');
        return;
      }

      for (const item of imported) {
        if (item?.title && typeof item.title === 'string' && !isNoteContentEmpty(item.content)) {
          await api.post('/notes', { title: item.title, content: item.content });
          importedCount += 1;
        } else {
          skippedCount += 1;
        }
      }

      if (importedCount > 0) {
        fetchNotes().catch(console.error);
      }

      if (importedCount === 0) {
        alert(`No valid notes found (${skippedCount} skipped)`);
      } else if (skippedCount > 0) {
        alert(`Imported ${importedCount} note(s), skipped ${skippedCount} invalid record(s)`);
      } else {
        alert(`Imported ${importedCount} note(s) successfully`);
      }
    } catch {
      if (importedCount > 0) {
        fetchNotes().catch(console.error);
        alert(`Import failed partway: ${importedCount} note(s) imported before error`);
      } else {
        alert('Failed to import notes');
      }
    } finally {
      e.target.value = '';
    }
  };

  const getPlainText = (html) => {
    if (typeof html !== 'string') return '';
    let text = '';
    let inTag = false;
    for (let i = 0; i < html.length; i += 1) {
      const ch = html[i];
      if (ch === '<') inTag = true;
      else if (ch === '>') inTag = false;
      else if (!inTag) text += ch;
    }
    return text.replace(/&nbsp;/gi, ' ');
  };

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

  return (
    <div className="min-h-screen bg-slate-50">
      <header className="no-print sticky top-0 z-30 bg-white border-b border-slate-200">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-9 h-9 rounded-lg bg-slate-900 text-white flex items-center justify-center shrink-0">
              <NotebookPen className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h1 className="text-base font-semibold text-slate-900 truncate">Notes App</h1>
              <p className="text-xs text-slate-500 truncate">
                Welcome, {user?.name || 'User'}!
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setShowProfile(true)}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-lg transition cursor-pointer"
            >
              <User className="w-4 h-4" />
              <span className="hidden sm:inline">Profile</span>
            </button>
            <button
              type="button"
              onClick={handleLogout}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-sm font-medium text-white bg-slate-900 hover:bg-slate-800 rounded-lg transition cursor-pointer"
            >
              <LogOut className="w-4 h-4" />
              <span className="hidden sm:inline">Logout</span>
            </button>
          </div>
        </div>
      </header>

      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          <section className="no-print lg:col-span-5 lg:sticky lg:top-24 bg-white rounded-2xl border border-slate-200 shadow-sm p-6">
            <h2 className="text-lg font-semibold text-slate-900 mb-4">
              {editId ? 'Edit Note' : 'Create New Note'}
            </h2>

            <form onSubmit={handleSubmit} className="space-y-4">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1.5">
                  Title
                </label>
                <input
                  type="text"
                  placeholder="Note Title"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  required
                  className="w-full px-3.5 py-2.5 text-sm bg-white border border-slate-200 rounded-lg text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-slate-900/10 focus:border-slate-400 transition"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1.5">
                  Content
                </label>
                <ReactQuill
                  theme="snow"
                  value={content}
                  onChange={setContent}
                  placeholder="Write your note here..."
                  className="quill-editor"
                />
              </div>

              <div className="flex items-center gap-2.5 pt-1">
                <button
                  type="submit"
                  disabled={isSubmitting}
                  className={`flex-1 inline-flex items-center justify-center gap-1.5 py-2.5 px-4 text-sm font-medium rounded-lg transition cursor-pointer disabled:opacity-60 ${
                    editId
                      ? 'bg-amber-500 hover:bg-amber-600 text-white'
                      : 'bg-slate-900 hover:bg-slate-800 text-white'
                  }`}
                >
                  {editId ? <Save className="w-4 h-4" /> : <Plus className="w-4 h-4" />}
                  {isSubmitting ? 'Saving...' : editId ? 'Update Note' : 'Save Note'}
                </button>

                {editId && (
                  <button
                    type="button"
                    onClick={handleCancelEdit}
                    className="inline-flex items-center gap-1.5 py-2.5 px-4 text-sm font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-lg transition cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                    Cancel
                  </button>
                )}
              </div>
            </form>
          </section>

          <section className="lg:col-span-7 space-y-5">
            <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <h2 className="text-base font-semibold text-slate-900">
                  My Notes{' '}
                  <span className="ml-1 inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium bg-slate-100 text-slate-700">
                    {filteredNotes.length}
                  </span>
                </h2>

                <div className="no-print flex flex-wrap items-center gap-2">
                  <div className="relative flex-1 sm:flex-initial">
                    <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type="text"
                      placeholder="Search notes..."
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      className="w-full sm:w-44 pl-9 pr-3 py-1.5 text-sm bg-slate-50 border border-slate-200 rounded-lg text-slate-900 placeholder:text-slate-400 focus:outline-none focus:bg-white focus:border-slate-400 transition"
                    />
                  </div>

                  <select
                    value={sortOrder}
                    onChange={(e) => setSortOrder(e.target.value)}
                    aria-label="Sort notes"
                    className="px-2.5 py-1.5 text-sm bg-slate-50 border border-slate-200 rounded-lg text-slate-700 focus:outline-none focus:bg-white focus:border-slate-400 cursor-pointer"
                  >
                    <option value="newest">Newest First</option>
                    <option value="oldest">Oldest First</option>
                  </select>

                  <select
                    defaultValue=""
                    onChange={handleExportFormat}
                    className="px-2.5 py-1.5 text-sm bg-slate-50 border border-slate-200 rounded-lg text-slate-700 focus:outline-none focus:bg-white focus:border-slate-400 cursor-pointer"
                    aria-label="Export notes"
                  >
                    <option value="" disabled>
                      Export...
                    </option>
                    <option value="pdf">Export as PDF</option>
                    <option value="word">Export as Word (.doc)</option>
                    <option value="json">Export as JSON</option>
                  </select>

                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-sm font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-lg transition cursor-pointer"
                  >
                    <Upload className="w-3.5 h-3.5" />
                    Import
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
            </div>

            {filteredNotes.length === 0 ? (
              <div className="bg-white rounded-2xl border border-dashed border-slate-300 p-12 text-center">
                <p className="text-sm text-slate-500">
                  No notes found. Create your first note!
                </p>
              </div>
            ) : (
              <div className="notes-grid grid grid-cols-1 sm:grid-cols-2 gap-4">
                {filteredNotes.map((note) => (
                  <article
                    key={note._id}
                    className="note-card bg-white rounded-2xl border border-slate-200 p-5 shadow-xs hover:shadow-md hover:border-slate-300 transition flex flex-col justify-between gap-4"
                  >
                    <div>
                      <h3 className="text-base font-semibold text-slate-900 mb-2 break-words">
                        {note.title}
                      </h3>
                      <div
                        className="note-content text-sm text-slate-600 leading-relaxed break-words max-h-48 overflow-y-auto"
                        dangerouslySetInnerHTML={{
                          __html: formatNoteContent(note.content),
                        }}
                      />
                    </div>

                    <div className="no-print flex items-center gap-2 pt-3 border-t border-slate-100">
                      <button
                        type="button"
                        onClick={() => handleEditClick(note)}
                        className="flex-1 inline-flex items-center justify-center gap-1 py-1.5 px-2.5 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg transition cursor-pointer"
                      >
                        <Pencil className="w-3.5 h-3.5" />
                        Edit
                      </button>
                      <button
                        type="button"
                        onClick={() => handleExportSingleWord(note)}
                        className="flex-1 inline-flex items-center justify-center gap-1 py-1.5 px-2.5 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg transition cursor-pointer"
                      >
                        <Download className="w-3.5 h-3.5" />
                        Export
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDelete(note._id)}
                        className="inline-flex items-center justify-center gap-1 py-1.5 px-2.5 text-xs font-medium text-red-600 bg-red-50 hover:bg-red-100 rounded-lg transition cursor-pointer"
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
        </div>
      </main>

      {showProfile && (
        <ProfileModal
          user={user}
          notesCount={notes.length}
          onClose={() => setShowProfile(false)}
          onLogout={handleLogout}
        />
      )}
    </div>
  );
};

export default Dashboard;
