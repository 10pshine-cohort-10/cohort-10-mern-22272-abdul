import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import ReactQuill from 'react-quill-new';
import 'react-quill-new/dist/quill.snow.css';
import DOMPurify from 'dompurify';
import api from '../services/api';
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

  return (
    <div className="dashboard-container">
      <div className="dashboard-header">
        <h2 className="dashboard-title">Welcome, {user?.name || 'User'}!</h2>
        <button onClick={handleLogout} className="logout-btn">Logout</button>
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

      <h3 className="notes-heading">My Notes ({notes.length})</h3>
      {notes.length === 0 ? (
        <p className="no-notes-text">No notes found. Create your first note above!</p>
      ) : (
        <div className="notes-grid">
          {notes.map((note) => (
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
    </div>
  );
};

export default Dashboard;