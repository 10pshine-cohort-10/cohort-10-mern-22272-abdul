import mongoose from 'mongoose';

export const NOTE_COLOR_LABELS = ['none', 'rose', 'amber', 'emerald', 'sky', 'violet'];
export const MAX_TAGS = 10;
export const MAX_TAG_LENGTH = 30;

const noteSchema = new mongoose.Schema(
  {
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    title: {
      type: String,
      required: true,
      trim: true,
      maxlength: 200,
    },
    content: {
      type: String,
      default: '',
    },
    isPinned: {
      type: Boolean,
      default: false,
    },
    tags: {
      type: [String],
      default: [],
    },
    colorLabel: {
      type: String,
      enum: NOTE_COLOR_LABELS,
      default: 'none',
    },
    deletedAt: {
      type: Date,
      default: null,
      index: true,
    },
    stateVersion: {
      type: Number,
      default: 0,
    },
  },
  { timestamps: true }
);

const Note = mongoose.model('Note', noteSchema);

export default Note;
