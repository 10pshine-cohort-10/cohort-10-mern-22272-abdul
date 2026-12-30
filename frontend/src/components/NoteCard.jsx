import {
  NotebookPen,
  Pencil,
  Trash2,
  Clock,
  FileDown,
  Pin,
  PinOff,
  RotateCcw,
  Tag,
} from 'lucide-react';
import {
  formatNoteContent,
  formatTimestamp,
  getColorOption,
  getPlainText,
} from '../utils/noteHelpers';

const cardActionClass =
  'inline-flex items-center justify-center gap-1.5 h-8 px-2.5 text-xs font-medium rounded-full transition cursor-pointer';

const NoteCard = ({
  note,
  viewMode,
  isTrashView,
  isPinning,
  onTogglePin,
  onEdit,
  onExportPDF,
  onDelete,
  onRestore,
  onPermanentDelete,
}) => {
  const plainText = getPlainText(note.content || '').trim();
  const noteWordCount = plainText ? plainText.split(/\s+/).length : 0;
  const listButtonClass = viewMode === 'list' ? 'sm:w-full sm:justify-start' : '';
  const noteTags = Array.isArray(note.tags) ? note.tags : [];
  const noteColor = getColorOption(note.colorLabel).value;
  const timestamp = isTrashView ? note.deletedAt : note.updatedAt || note.createdAt;

  return (
    <article
      data-color={noteColor}
      className={`note-card group bg-card rounded-[22px] border border-line ${
        viewMode === 'list'
          ? 'flex flex-col sm:flex-row gap-4 sm:gap-6 p-5 sm:p-6'
          : 'flex flex-col p-5 sm:p-6'
      }`}
    >
      <div className="min-w-0 flex-1">
        <div className="flex items-start gap-3.5">
          <div className="note-icon w-11 h-11 rounded-2xl flex items-center justify-center shrink-0">
            {isTrashView ? (
              <Trash2 className="w-5 h-5" strokeWidth={1.9} />
            ) : (
              <NotebookPen className="w-5 h-5" strokeWidth={1.9} />
            )}
          </div>
          <div className="min-w-0 flex-1 pt-0.5">
            <div className="flex items-start justify-between gap-2">
              <h3
                title={note.title}
                className="text-[17px] font-semibold text-ink leading-snug tracking-[-0.01em] break-words min-w-0 flex-1"
              >
                {note.title}
              </h3>
              {!isTrashView && (
                <button
                  type="button"
                  onClick={() => onTogglePin(note)}
                  disabled={isPinning}
                  aria-label={note.isPinned ? 'Unpin note' : 'Pin note'}
                  title={note.isPinned ? 'Unpin note' : 'Pin note'}
                  className={`note-pin-btn no-print inline-flex items-center justify-center w-8 h-8 rounded-lg border transition cursor-pointer shrink-0 disabled:opacity-50 ${
                    note.isPinned
                      ? 'is-pinned bg-accent-soft border-line text-accent'
                      : 'bg-card border-line text-muted hover:text-ink hover:bg-panel'
                  }`}
                >
                  {note.isPinned ? (
                    <PinOff className="w-3.5 h-3.5" />
                  ) : (
                    <Pin className="w-3.5 h-3.5" />
                  )}
                </button>
              )}
            </div>
            {timestamp && (
              <div className="flex flex-wrap items-center gap-x-2 gap-y-1 mt-1.5">
                <p className="inline-flex items-center gap-1.5 text-xs text-muted">
                  {isTrashView ? (
                    <Trash2 className="w-3.5 h-3.5" />
                  ) : (
                    <Clock className="w-3.5 h-3.5" />
                  )}
                  {isTrashView
                    ? `Deleted ${formatTimestamp(note.deletedAt)}`
                    : formatTimestamp(timestamp)}
                </p>
                {note.isPinned && !isTrashView && (
                  <span className="note-pinned-badge inline-flex items-center gap-1 h-5 px-1.5 rounded-full bg-accent-soft text-accent text-[10px] font-semibold uppercase tracking-wide">
                    <Pin className="w-2.5 h-2.5" />
                    Pinned
                  </span>
                )}
              </div>
            )}
          </div>
        </div>

        {noteTags.length > 0 && (
          <div className="flex flex-wrap items-center gap-1.5 mt-3">
            {noteTags.map((tag) => (
              <span
                key={tag}
                className="inline-flex items-center gap-1 h-6 px-2 rounded-full bg-panel border border-line text-[11px] font-medium text-muted"
              >
                <Tag className="w-3 h-3" />
                {tag}
              </span>
            ))}
          </div>
        )}

        <div
          className="note-content text-sm leading-7 break-words mt-4"
          dangerouslySetInnerHTML={{
            __html: formatNoteContent(note.content),
          }}
        />
      </div>

      <div
        className={`note-card-footer no-print flex items-center gap-2 ${
          viewMode === 'list'
            ? 'shrink-0 justify-end pt-4 border-t border-line sm:justify-start sm:pt-0 sm:border-t-0 sm:border-l sm:pl-5 sm:flex-col sm:items-stretch sm:w-32'
            : 'mt-5 pt-4 border-t border-line/80 justify-between'
        }`}
      >
        {viewMode === 'grid' && (
          <span className="note-word-count inline-flex items-center h-7 px-2.5 rounded-full bg-canvas border border-line text-[11px] font-medium text-muted">
            {noteWordCount} {noteWordCount === 1 ? 'word' : 'words'}
          </span>
        )}
        <div
          className={`flex items-center gap-1 ${
            viewMode === 'list' ? 'sm:flex-col sm:items-stretch' : ''
          }`}
        >
          {isTrashView ? (
            <>
              <button
                type="button"
                onClick={() => onRestore(note)}
                className={`${cardActionClass} note-edit-btn bg-accent-soft text-accent hover:opacity-80 ${listButtonClass}`}
              >
                <RotateCcw className="w-3.5 h-3.5" />
                Restore
              </button>
              <button
                type="button"
                onClick={() => onPermanentDelete(note)}
                className={`${cardActionClass} text-muted hover:text-danger hover:bg-danger-soft ${listButtonClass}`}
                aria-label="Delete note permanently"
              >
                <Trash2 className="w-3.5 h-3.5" />
                Delete
              </button>
            </>
          ) : (
            <>
              <button
                type="button"
                onClick={() => onEdit(note)}
                className={`${cardActionClass} note-edit-btn bg-accent-soft text-accent hover:opacity-80 ${listButtonClass}`}
              >
                <Pencil className="w-3.5 h-3.5" />
                Edit
              </button>
              <button
                type="button"
                onClick={() => onExportPDF(note)}
                className={`${cardActionClass} text-muted hover:text-ink hover:bg-canvas ${listButtonClass}`}
              >
                <FileDown className="w-3.5 h-3.5" />
                PDF
              </button>
              <button
                type="button"
                onClick={() => onDelete(note._id)}
                className={`${cardActionClass} text-muted hover:text-danger hover:bg-danger-soft ${listButtonClass}`}
                aria-label="Move note to trash"
              >
                <Trash2 className="w-3.5 h-3.5" />
                Trash
              </button>
            </>
          )}
        </div>
      </div>
    </article>
  );
};

export default NoteCard;
