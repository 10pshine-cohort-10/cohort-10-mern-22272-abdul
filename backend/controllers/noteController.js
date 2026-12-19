import Note from '../models/Note.js';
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

const getNotes = async (req, res, next) => {
  try {
    const notes = await Note.find({ user: req.user.id }).sort({ createdAt: -1 });
    res.status(200).json(notes);
  } catch (error) {
    next(error);
  }
};

const createNote = async (req, res, next) => {
  try {
    const { title, content } = req.body;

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

    const note = await Note.create({
      title: title.trim(),
      content,
      user: req.user.id,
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
    const note = await Note.findById(req.params.id);

    if (!note) {
      res.status(404);
      throw new Error('Note not found');
    }

    if (note.user.toString() !== req.user.id) {
      res.status(403);
      throw new Error('User not authorized to update this note');
    }

    const { title, content } = req.body;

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

    const updatedNote = await Note.findByIdAndUpdate(
      req.params.id,
      { title: title.trim(), content },
      { returnDocument: 'after', runValidators: true }
    );

    if (!updatedNote) {
      res.status(404);
      throw new Error('Note not found');
    }

    req.app.get('io')?.to(req.user.id).emit('note:updated', updatedNote);
    res.status(200).json(updatedNote);
  } catch (error) {
    next(error);
  }
};

const deleteNote = async (req, res, next) => {
  try {
    const note = await Note.findById(req.params.id);

    if (!note) {
      res.status(404);
      throw new Error('Note not found');
    }

    if (note.user.toString() !== req.user.id) {
      res.status(403);
      throw new Error('User not authorized to delete this note');
    }

    await note.deleteOne();
    logger.info(`Note deleted by user: ${req.user.email}`);
    req.app.get('io')?.to(req.user.id).emit('note:deleted', req.params.id);
    res.status(200).json({ message: 'Note removed' });
  } catch (error) {
    next(error);
  }
};

export default {
  getNotes,
  createNote,
  updateNote,
  deleteNote,
};