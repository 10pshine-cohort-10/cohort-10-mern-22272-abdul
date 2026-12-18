import { Link } from 'react-router-dom';
import { ArrowLeft } from 'lucide-react';

const NotFound = () => {
  return (
    <div className="min-h-screen bg-slate-50 flex items-center justify-center px-4">
      <div className="w-full max-w-md bg-white rounded-2xl border border-slate-200 shadow-sm p-8 text-center">
        <h1 className="text-6xl font-bold text-slate-900 tracking-tight">404</h1>
        <h2 className="text-xl font-semibold text-slate-800 mt-3">Page Not Found</h2>
        <p className="text-sm text-slate-500 mt-2 mb-6">
          Oops! The page you are looking for does not exist.
        </p>
        <Link
          to="/"
          className="inline-flex items-center gap-2 py-2.5 px-5 bg-slate-900 hover:bg-slate-800 text-white text-sm font-medium rounded-lg transition"
        >
          <ArrowLeft className="w-4 h-4" />
          Go Back to Home
        </Link>
      </div>
    </div>
  );
};

export default NotFound;
