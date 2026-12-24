import Note, {
  NOTE_COLOR_LABELS,
  MAX_TAGS,
  MAX_TAG_LENGTH,
} from '../models/Note.js';
import logger from '../config/logger.js';

const htmlPattern = /^<(p|h[1-6]|ul|ol|blockquote)\b[^>]*>[\s\S]*$/i;

const isContentEmpty = (content) => {
  if (typeof content !== 'string' || !content.trim()) return true;
  if (!htmlPattern.test(content)) return false;

  let stripped = '';
  let inTag = false;
  for (let i = 0; i < content.length; i += 1) {
    const ch = content[i];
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

const normalizeTags = (tags) => {
  if (!Array.isArray(tags)) {
    return { error: 'Tags must be an array of strings' };
  }
  if (tags.length > MAX_TAGS) {
    return { error: `A note can have at most ${MAX_TAGS} tags` };
  }

  const cleanTags = [];
  const seen = new Set();

  for (const tag of tags) {
    if (typeof tag !== 'string') {
      return { error: 'Tags must be an array of strings' };
    }
    const trimmed = tag.trim();
    if (!trimmed) continue;
    if (trimmed.length > MAX_TAG_LENGTH) {
      return { error: `Tags must be ${MAX_TAG_LENGTH} characters or fewer` };
    }
    const key = trimmed.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    cleanTags.push(trimmed);
  }

  return { tags: cleanTags };
};

const validateColorLabel = (colorLabel) =>
  typeof colorLabel === 'string' && NOTE_COLOR_LABELS.includes(colorLabel);

const getOwnedNote = async (id, userId, action) => {
  const note = await Note.findById(id);
  if (!note) {
    const error = new Error('Note not found');
    error.status = 404;
    throw error;
  }
  if (note.user.toString() !== userId) {
    const error = new Error(`User not authorized to ${action} this note`);
    error.status = 403;
    throw error;
  }
  return note;
};

const stateConflict = (message) => {
  const error = new Error(message);
  error.status = 409;
  return error;
};

const parseTrashTimestamp = (deletedAt) => {
  if (!deletedAt) return { error: 'Trash timestamp is required' };
  if (typeof deletedAt !== 'string') return { error: 'Invalid trash timestamp' };
  const date = new Date(deletedAt);
  if (Number.isNaN(date.getTime())) return { error: 'Invalid trash timestamp' };
  return { date };
};

const getNotes = async (req, res, next) => {
  try {
    const notes = await Note.find({ user: req.user.id, deletedAt: null }).sort({
      isPinned: -1,
      createdAt: -1,
    });
    res.status(200).json(notes);
  } catch (error) {
    next(error);
  }
};

const getTrashNotes = async (req, res, next) => {
  try {
    const notes = await Note.find({
      user: req.user.id,
      deletedAt: { $ne: null },
    }).sort({ deletedAt: -1 });
    res.status(200).json(notes);
  } catch (error) {
    next(error);
  }
};

const createNote = async (req, res, next) => {
  try {
    const { title, content, tags = [], colorLabel = 'none' } = req.body;

    if (typeof title !== 'string' || !title.trim()) {
      res.status(400);
      throw new Error('Title is required');
    }

    if (typeof content !== 'string') {
      res.status(400);
      throw new Error('Content must be a string');
    }

    if (isContentEmpty(content)) {
      res.status(400);
      throw new Error('Content is required');
    }

    const normalized = normalizeTags(tags);
    if (normalized.error) {
      res.status(400);
      throw new Error(normalized.error);
    }

    if (!validateColorLabel(colorLabel)) {
      res.status(400);
      throw new Error('Invalid color label');
    }

    const note = await Note.create({
      title: title.trim(),
      content,
      user: req.user.id,
      tags: normalized.tags,
      colorLabel,
    });

    logger.info(`Note created by user: ${req.user.email}`);
    req.app.get('io')?.to(req.user.id).emit('note:created', note);
    res.status(201).json(note);
  } catch (error) {
    next(error);
  }
};

const updateNote = async (req, res, next) => {
  try {
    const note = await getOwnedNote(req.params.id, req.user.id, 'update');

    if (note.deletedAt) {
      res.status(400);
      throw new Error('Cannot update a note in trash');
    }

    const { title, content, tags, colorLabel } = req.body;

    if (typeof title !== 'string' || !title.trim()) {
      res.status(400);
      throw new Error('Title is required');
    }

    if (typeof content !== 'string') {
      res.status(400);
      throw new Error('Content must be a string');
    }

    if (isContentEmpty(content)) {
      res.status(400);
      throw new Error('Content is required');
    }

    const updates = { title: title.trim(), content };

    if (tags !== undefined) {
      const normalized = normalizeTags(tags);
      if (normalized.error) {
        res.status(400);
        throw new Error(normalized.error);
      }
      updates.tags = normalized.tags;
    }

    if (colorLabel !== undefined) {
      if (!validateColorLabel(colorLabel)) {
        res.status(400);
        throw new Error('Invalid color label');
      }
      updates.colorLabel = colorLabel;
    }

    const updatedNote = await Note.findOneAndUpdate(
      { _id: req.params.id, user: req.user.id, deletedAt: null },
      { ...updates, $inc: { stateVersion: 1 } },
      { returnDocument: 'after', runValidators: true }
    );

    if (!updatedNote) {
      throw stateConflict('Note is no longer active');
    }

    req.app.get('io')?.to(req.user.id).emit('note:updated', updatedNote);
    res.status(200).json(updatedNote);
  } catch (error) {
    if (error.status) res.status(error.status);
    next(error);
  }
};

const togglePin = async (req, res, next) => {
  try {
    const note = await getOwnedNote(req.params.id, req.user.id, 'pin');

    if (note.deletedAt) {
      res.status(400);
      throw new Error('Cannot pin a note in trash');
    }

    if (typeof req.body?.isPinned !== 'boolean') {
      res.status(400);
      throw new Error('isPinned must be a boolean');
    }

    const updatedNote = await Note.findOneAndUpdate(
      { _id: req.params.id, user: req.user.id, deletedAt: null },
      { isPinned: req.body.isPinned, $inc: { stateVersion: 1 } },
      { returnDocument: 'after', runValidators: true }
    );

    if (!updatedNote) {
      throw stateConflict('Note is no longer active');
    }

    req.app.get('io')?.to(req.user.id).emit('note:updated', updatedNote);
    res.status(200).json(updatedNote);
  } catch (error) {
    if (error.status) res.status(error.status);
    next(error);
  }
};

const deleteNote = async (req, res, next) => {
  try {
    const note = await getOwnedNote(req.params.id, req.user.id, 'delete');

    if (note.deletedAt) {
      res.status(400);
      throw new Error('Note is already in trash');
    }

    const trashedNote = await Note.findOneAndUpdate(
      { _id: req.params.id, user: req.user.id, deletedAt: null },
      { deletedAt: new Date(), $inc: { stateVersion: 1 } },
      { returnDocument: 'after' }
    );

    if (!trashedNote) {
      throw stateConflict('Note is already in trash');
    }

    logger.info(`Note moved to trash by user: ${req.user.email}`);
    req.app.get('io')?.to(req.user.id).emit('note:trashed', trashedNote);
    res.status(200).json({ message: 'Note moved to trash', note: trashedNote });
  } catch (error) {
    if (error.status) res.status(error.status);
    next(error);
  }
};

const restoreNote = async (req, res, next) => {
  try {
    const note = await getOwnedNote(req.params.id, req.user.id, 'restore');

    if (!note.deletedAt) {
      res.status(400);
      throw new Error('Note is not in trash');
    }

    const { date: expectedDeletedAt, error: timestampError } = parseTrashTimestamp(
      (req.body || {}).deletedAt
    );
    if (timestampError) {
      res.status(400);
      throw new Error(timestampError);
    }

    const restoredNote = await Note.findOneAndUpdate(
      { _id: req.params.id, user: req.user.id, deletedAt: expectedDeletedAt },
      { deletedAt: null, $inc: { stateVersion: 1 } },
      { returnDocument: 'after' }
    );

    if (!restoredNote) {
      throw stateConflict('Note is no longer in trash');
    }

    logger.info(`Note restored by user: ${req.user.email}`);
    req.app.get('io')?.to(req.user.id).emit('note:restored', restoredNote);
    res.status(200).json(restoredNote);
  } catch (error) {
    if (error.status) res.status(error.status);
    next(error);
  }
};

const permanentDeleteNote = async (req, res, next) => {
  try {
    const note = await getOwnedNote(req.params.id, req.user.id, 'delete');

    if (!note.deletedAt) {
      res.status(400);
      throw new Error('Note must be in trash before permanent deletion');
    }

    const { date: expectedDeletedAt, error: timestampError } = parseTrashTimestamp(
      (req.body || {}).deletedAt
    );
    if (timestampError) {
      res.status(400);
      throw new Error(timestampError);
    }

    const result = await Note.deleteOne({
      _id: req.params.id,
      user: req.user.id,
      deletedAt: expectedDeletedAt,
    });

    if (result.deletedCount !== 1) {
      throw stateConflict('Note is no longer in trash');
    }

    logger.info(`Note permanently deleted by user: ${req.user.email}`);
    req.app.get('io')?.to(req.user.id).emit('note:deleted', req.params.id);
    res.status(200).json({ message: 'Note permanently deleted' });
  } catch (error) {
    if (error.status) res.status(error.status);
    next(error);
  }
};

export default {
  getNotes,
  getTrashNotes,
  createNote,
  updateNote,
  togglePin,
  deleteNote,
  restoreNote,
  permanentDeleteNote,
};
