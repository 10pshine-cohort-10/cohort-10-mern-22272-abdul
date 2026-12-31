import { useEffect } from 'react';
import { createPortal } from 'react-dom';
import { User, Mail, FileText, LogOut, X } from 'lucide-react';
import useFocusTrap from '../hooks/useFocusTrap';

const ProfileModal = ({ user, notesCount, onClose, onLogout }) => {
  const dialogRef = useFocusTrap();

  useEffect(() => {
    const handleKeyDown = (e) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [onClose]);

  return createPortal(
    <div className="fixed inset-0 z-50 flex items-center justify-center px-4">
      <button
        type="button"
        aria-label="Close profile"
        tabIndex={-1}
        className="fixed inset-0 bg-black/45 backdrop-blur-[2px] cursor-default"
        onClick={onClose}
      />
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="profile-modal-title"
        tabIndex={-1}
        className="relative z-10 w-full max-w-md bg-card rounded-2xl border border-line shadow-xl p-6"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-line pb-4 mb-5">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-full bg-ink text-canvas flex items-center justify-center">
              <User className="w-5 h-5" />
            </div>
            <div>
              <h3 id="profile-modal-title" className="text-base font-semibold text-ink">
                User Profile
              </h3>
              <p className="text-xs text-muted">Account overview</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close profile"
            className="text-muted hover:text-ink p-1.5 rounded-lg hover:bg-panel transition cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="space-y-2.5">
          <div className="flex items-center gap-3 px-3 py-2.5 rounded-lg bg-canvas border border-line">
            <User className="w-4 h-4 text-muted shrink-0" />
            <div className="text-sm min-w-0">
              <span className="text-muted block text-xs">Name</span>
              <span className="font-medium text-ink break-words">{user?.name || 'User'}</span>
            </div>
          </div>

          <div className="flex items-center gap-3 px-3 py-2.5 rounded-lg bg-canvas border border-line">
            <Mail className="w-4 h-4 text-muted shrink-0" />
            <div className="text-sm min-w-0">
              <span className="text-muted block text-xs">Email</span>
              <span className="font-medium text-ink break-words">{user?.email || 'N/A'}</span>
            </div>
          </div>

          <div className="flex items-center gap-3 px-3 py-2.5 rounded-lg bg-canvas border border-line">
            <FileText className="w-4 h-4 text-muted shrink-0" />
            <div className="text-sm min-w-0">
              <span className="text-muted block text-xs">Total Notes</span>
              <span className="font-medium text-ink">{notesCount}</span>
            </div>
          </div>
        </div>

        <div className="flex items-center justify-end gap-2 mt-6 pt-4 border-t border-line">
          <button
            type="button"
            onClick={onClose}
            data-autofocus
            className="inline-flex items-center justify-center h-9 px-4 text-sm font-medium text-ink bg-card border border-line hover:bg-canvas rounded-lg transition cursor-pointer"
          >
            Close
          </button>
          <button
            type="button"
            onClick={onLogout}
            className="inline-flex items-center gap-1.5 h-9 px-4 text-sm font-medium text-danger bg-danger-soft hover:opacity-85 rounded-lg transition cursor-pointer"
          >
            <LogOut className="w-4 h-4" />
            Logout
          </button>
        </div>
      </div>
    </div>,
    document.body
  );
};

export default ProfileModal;
