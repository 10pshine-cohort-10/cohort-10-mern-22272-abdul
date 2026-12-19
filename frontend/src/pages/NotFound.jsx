import { Link } from 'react-router-dom';
import { ArrowLeft } from 'lucide-react';

const NotFound = () => {
  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 flex items-center justify-center px-4 transition-colors">
      <div className="w-full max-w-md bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm p-8 text-center">
        <h1 className="text-6xl font-bold text-slate-900 dark:text-slate-100 tracking-tight">404</h1>
        <h2 className="text-xl font-semibold text-slate-800 dark:text-slate-200 mt-3">Page Not Found</h2>
        <p className="text-sm text-slate-500 dark:text-slate-400 mt-2 mb-6">
          Oops! The page you are looking for does not exist.
        </p>
        <Link
          to="/"
          className="inline-flex items-center gap-2 py-2.5 px-5 bg-slate-900 dark:bg-slate-100 hover:bg-slate-800 dark:hover:bg-white text-white dark:text-slate-900 text-sm font-medium rounded-lg transition"
        >
          <ArrowLeft className="w-4 h-4" />
          Go Back to Home
        </Link>
      </div>
    </div>
  );
};

export default NotFound;
