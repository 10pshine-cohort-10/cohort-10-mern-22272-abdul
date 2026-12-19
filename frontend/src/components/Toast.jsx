import { createContext, useContext, useState, useCallback, useRef, useEffect } from 'react';
import { CheckCircle2, AlertCircle, Info, Pencil, Trash2, X } from 'lucide-react';

const ToastContext = createContext({
  showToast: () => {},
  success: () => {},
  error: () => {},
  info: () => {},
  updated: () => {},
  deleted: () => {},
});

const toastConfig = {
  success: {
    Icon: CheckCircle2,
    border: 'border-l-4 border-l-emerald-500 border-slate-200',
    iconWrap: 'bg-emerald-50 text-emerald-600',
    bar: 'bg-emerald-500',
    title: 'Success',
  },
  updated: {
    Icon: Pencil,
    border: 'border-l-4 border-l-amber-500 border-slate-200',
    iconWrap: 'bg-amber-50 text-amber-600',
    bar: 'bg-amber-500',
    title: 'Updated',
  },
  deleted: {
    Icon: Trash2,
    border: 'border-l-4 border-l-rose-500 border-slate-200',
    iconWrap: 'bg-rose-50 text-rose-600',
    bar: 'bg-rose-500',
    title: 'Deleted',
  },
  error: {
    Icon: AlertCircle,
    border: 'border-l-4 border-l-red-500 border-slate-200',
    iconWrap: 'bg-red-50 text-red-600',
    bar: 'bg-red-500',
    title: 'Error',
  },
  info: {
    Icon: Info,
    border: 'border-l-4 border-l-blue-500 border-slate-200',
    iconWrap: 'bg-blue-50 text-blue-600',
    bar: 'bg-blue-500',
    title: 'Info',
  },
};

export const ToastProvider = ({ children }) => {
  const [toasts, setToasts] = useState([]);
  const idCounter = useRef(0);

  const dismissToast = useCallback((id) => {
    setToasts((prev) =>
      prev.map((t) => (t.id === id ? { ...t, closing: true } : t))
    );
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 220);
  }, []);

  const showToast = useCallback(
    (message, type = 'info', duration = 3500) => {
      idCounter.current += 1;
      const id = idCounter.current;
      setToasts((prev) => [...prev, { id, message, type, duration, closing: false }]);
      setTimeout(() => dismissToast(id), duration);
    },
    [dismissToast]
  );

  useEffect(() => {
    try {
      const pending = sessionStorage.getItem('pendingToast');
      if (pending) {
        sessionStorage.removeItem('pendingToast');
        const parsed = JSON.parse(pending);
        if (parsed?.message) {
          showToast(parsed.message, parsed.type || 'info');
        }
      }
    } catch {
      sessionStorage.removeItem('pendingToast');
    }
  }, [showToast]);

  const success = useCallback((msg) => showToast(msg, 'success'), [showToast]);
  const updated = useCallback((msg) => showToast(msg, 'updated'), [showToast]);
  const deleted = useCallback((msg) => showToast(msg, 'deleted'), [showToast]);
  const error = useCallback((msg) => showToast(msg, 'error', 4000), [showToast]);
  const info = useCallback((msg) => showToast(msg, 'info'), [showToast]);

  return (
    <ToastContext.Provider value={{ showToast, success, updated, deleted, error, info }}>
      {children}
      <div
        className="no-print fixed bottom-5 right-5 z-50 flex flex-col gap-2.5 w-80 max-w-[calc(100vw-2rem)] pointer-events-none"
        aria-live="polite"
        aria-atomic="false"
      >
        {toasts.map((toast) => {
          const cfg = toastConfig[toast.type] || toastConfig.info;
          const Icon = cfg.Icon;
          return (
            <div
              key={toast.id}
              role="status"
              className={`pointer-events-auto relative overflow-hidden bg-white dark:bg-slate-900 rounded-xl border dark:border-slate-800 shadow-xl ${cfg.border} ${
                toast.closing ? 'toast-exit' : 'toast-enter'
              }`}
            >
              <div className="flex items-start gap-3 p-3.5 pr-3">
                <div className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 ${cfg.iconWrap}`}>
                  <Icon className="w-4 h-4" />
                </div>
                <div className="flex-1 min-w-0 pt-0.5">
                  <p className="text-xs font-semibold text-slate-900 dark:text-slate-100 leading-none mb-1">
                    {cfg.title}
                  </p>
                  <p className="text-xs text-slate-600 dark:text-slate-300 leading-snug break-words">
                    {toast.message}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => dismissToast(toast.id)}
                  aria-label="Dismiss notification"
                  className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 p-1 rounded-md hover:bg-slate-100 dark:hover:bg-slate-800 transition cursor-pointer shrink-0"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
              <div
                className={`toast-progress-bar h-0.5 ${cfg.bar}`}
                style={{ animationDuration: `${toast.duration}ms` }}
              />
            </div>
          );
        })}
      </div>
    </ToastContext.Provider>
  );
};

// eslint-disable-next-line react-refresh/only-export-components
export const useToast = () => useContext(ToastContext);
