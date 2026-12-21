import { Link } from 'react-router-dom';
import { ArrowLeft } from 'lucide-react';

const NotFound = () => {
  return (
    <div className="min-h-screen bg-canvas flex items-center justify-center px-4 transition-colors">
      <div className="w-full max-w-md bg-card rounded-2xl border border-line p-8 text-center">
        <h1 className="text-6xl font-bold text-ink tracking-tight">404</h1>
        <h2 className="text-xl font-semibold text-ink mt-3">Page Not Found</h2>
        <p className="text-sm text-muted mt-2 mb-6">
          Oops! The page you are looking for does not exist.
        </p>
        <Link
          to="/"
          className="inline-flex items-center gap-2 h-10 px-5 bg-ink text-canvas hover:opacity-90 text-sm font-medium rounded-lg transition"
        >
          <ArrowLeft className="w-4 h-4" />
          Go Back to Home
        </Link>
      </div>
    </div>
  );
};

export default NotFound;
