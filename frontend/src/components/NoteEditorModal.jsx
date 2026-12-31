import { createPortal } from 'react-dom';
import ReactQuill from 'react-quill-new';
import {
  NotebookPen,
  Pencil,
  Plus,
  Save,
  X,
  Tag,
  Palette,
  AlertCircle,
} from 'lucide-react';
import useFocusTrap from '../hooks/useFocusTrap';
import {
  MAX_TAGS,
  colorLabelOptions,
  editorModules,
  getColorOption,
} from '../utils/noteHelpers';

const NoteEditorModal = ({
  isOpen,
  editId,
  title,
  content,
  tags,
  tagInput,
  colorLabel,
  editorError,
  isSubmitting,
  hasDraft,
  wordCount,
  charCount,
  onTitleChange,
  onContentChange,
  onColorChange,
  onTagInputChange,
  onTagKeyDown,
  onAddTag,
  onRemoveTag,
  onSubmit,
  onClose,
}) => {
  const editorDialogRef = useFocusTrap(isOpen);

  if (!isOpen) return null;

  return createPortal(
    <div className="no-print fixed inset-0 z-50 flex items-start sm:items-center justify-center p-0 sm:p-4 overflow-y-auto">
      <button
        type="button"
        aria-label="Close editor"
        tabIndex={-1}
        className="fixed inset-0 bg-black/50 backdrop-blur-sm cursor-default"
        onClick={onClose}
      />
      <div
        ref={editorDialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="editor-title"
        tabIndex={-1}
        className="relative z-10 w-full sm:max-w-2xl min-h-screen sm:min-h-0 sm:my-6 sm:max-h-[90vh] bg-card sm:rounded-2xl border border-line shadow-2xl flex flex-col overflow-hidden"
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
            onClick={onClose}
            disabled={isSubmitting}
            aria-label="Close editor"
            className="inline-flex items-center justify-center w-8 h-8 text-muted hover:text-ink hover:bg-panel rounded-lg transition cursor-pointer disabled:opacity-60 shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={onSubmit} className="flex-1 min-h-0 flex flex-col">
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
                onChange={(e) => onTitleChange(e.target.value)}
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
                      onClick={() => onColorChange(option.value)}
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
                        onClick={() => onRemoveTag(tag)}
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
                  onChange={(e) => onTagInputChange(e.target.value)}
                  onKeyDown={onTagKeyDown}
                  placeholder="Add a tag and press Enter..."
                  className="flex-1 h-9 px-3 text-sm bg-card border border-line rounded-lg text-ink placeholder:text-muted/70 focus:outline-none focus:border-accent focus:ring-2 focus:ring-accent/15 transition"
                />
                <button
                  type="button"
                  onClick={onAddTag}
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
                onChange={onContentChange}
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
                onClick={onClose}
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
  );
};

export default NoteEditorModal;
