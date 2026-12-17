import { useState, useEffect, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import ReactQuill from 'react-quill-new';
import 'react-quill-new/dist/quill.snow.css';
import DOMPurify from 'dompurify';
import api from '../services/api';
import ProfileModal from '../components/ProfileModal';
import './Dashboard.css';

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
    if (!localStorage.getItem('token')) {
      navigate('/login');
    } else {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      fetchNotes().catch(console.error);
    }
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
    <div className="dashboard-container">
      <div className="dashboard-header">
        <h2 className="dashboard-title">Welcome, {user?.name || 'User'}!</h2>
        <div className="header-actions">
          <button type="button" onClick={() => setShowProfile(true)} className="profile-btn">
            Profile
          </button>
          <button onClick={handleLogout} className="logout-btn">Logout</button>
        </div>
      </div>

      <div className="form-container">
        <h3 className="form-heading">
          {editId ? 'Edit Note' : 'Create New Note'}
        </h3>

        <form onSubmit={handleSubmit} className="note-form">
          <input
            type="text"
            placeholder="Note Title"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            required
            className="form-input"
          />

          <ReactQuill
            theme="snow"
            value={content}
            onChange={setContent}
            placeholder="Write your note here..."
            className="quill-editor"
          />

          <div className="button-group">
            <button
              type="submit"
              disabled={isSubmitting}
              className={`submit-btn ${editId ? 'btn-warning' : 'btn-primary'}`}
            >
              {isSubmitting ? 'Saving...' : (editId ? 'Update Note' : 'Save Note')}
            </button>

            {editId && (
              <button
                type="button"
                onClick={handleCancelEdit}
                className="submit-btn btn-secondary"
              >
                Cancel
              </button>
            )}
          </div>
        </form>
      </div>

      <div className="notes-toolbar">
        <h3 className="notes-heading">My Notes ({filteredNotes.length})</h3>
        <div className="toolbar-controls">
          <input
            type="text"
            placeholder="Search notes..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="search-input"
          />
          <select
            value={sortOrder}
            onChange={(e) => setSortOrder(e.target.value)}
            className="sort-select"
          >
            <option value="newest">Newest First</option>
            <option value="oldest">Oldest First</option>
          </select>
          <button type="button" onClick={handleExport} className="toolbar-btn">
            Export
          </button>
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="toolbar-btn"
          >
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

      {filteredNotes.length === 0 ? (
        <p className="no-notes-text">No notes found. Create your first note above!</p>
      ) : (
        <div className="notes-grid">
          {filteredNotes.map((note) => (
            <div key={note._id} className="note-card">
              <h4 className="note-title">{note.title}</h4>
              <div
                className="note-content"
                dangerouslySetInnerHTML={{
                  __html: formatNoteContent(note.content),
                }}
              />
              <div className="action-buttons">
                <button onClick={() => handleEditClick(note)} className="edit-btn">Edit</button>
                <button onClick={() => handleDelete(note._id)} className="delete-btn">Delete</button>
              </div>
            </div>
          ))}
        </div>
      )}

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