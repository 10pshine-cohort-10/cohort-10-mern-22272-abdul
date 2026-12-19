import { useEffect } from 'react';
import { User, Mail, FileText, LogOut, X } from 'lucide-react';

const ProfileModal = ({ user, notesCount, onClose, onLogout }) => {
  useEffect(() => {
    const handleKeyDown = (e) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [onClose]);

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-[1px] flex items-center justify-center px-4"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="profile-modal-title"
        className="w-full max-w-md bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-lg p-6"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-4 mb-5">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-full bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 flex items-center justify-center">
              <User className="w-5 h-5" />
            </div>
            <div>
              <h3 id="profile-modal-title" className="text-base font-semibold text-slate-900 dark:text-slate-100">User Profile</h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">Account overview</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close profile"
            className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 p-1 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 transition cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="space-y-3">
          <div className="flex items-center gap-3 p-3 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-100 dark:border-slate-800">
            <User className="w-4 h-4 text-slate-500 dark:text-slate-400 shrink-0" />
            <div className="text-sm">
              <span className="text-slate-500 dark:text-slate-400 block text-xs">Name</span>
              <span className="font-medium text-slate-900 dark:text-slate-100">{user?.name || 'User'}</span>
            </div>
          </div>

          <div className="flex items-center gap-3 p-3 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-100 dark:border-slate-800">
            <Mail className="w-4 h-4 text-slate-500 dark:text-slate-400 shrink-0" />
            <div className="text-sm">
              <span className="text-slate-500 dark:text-slate-400 block text-xs">Email</span>
              <span className="font-medium text-slate-900 dark:text-slate-100">{user?.email || 'N/A'}</span>
            </div>
          </div>

          <div className="flex items-center gap-3 p-3 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-100 dark:border-slate-800">
            <FileText className="w-4 h-4 text-slate-500 dark:text-slate-400 shrink-0" />
            <div className="text-sm">
              <span className="text-slate-500 dark:text-slate-400 block text-xs">Total Notes</span>
              <span className="font-medium text-slate-900 dark:text-slate-100">{notesCount}</span>
            </div>
          </div>
        </div>

        <div className="flex items-center justify-end gap-2.5 mt-6 pt-4 border-t border-slate-100 dark:border-slate-800">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 text-sm font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-700 rounded-lg transition cursor-pointer"
          >
            Close
          </button>
          <button
            type="button"
            onClick={onLogout}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-medium text-white bg-red-600 hover:bg-red-700 rounded-lg transition cursor-pointer"
          >
            <LogOut className="w-4 h-4" />
            Logout
          </button>
        </div>
      </div>
    </div>
  );
};

export default ProfileModal;
