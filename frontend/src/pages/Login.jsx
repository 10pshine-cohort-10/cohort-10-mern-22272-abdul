import { useState } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { NotebookPen, Mail, Lock, Eye, EyeOff } from 'lucide-react';
import api from '../services/api';
import { useToast } from '../components/Toast';
import ThemeToggle from '../components/ThemeToggle';
import AuthVisual from '../components/AuthVisual';

const Login = () => {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  const navigate = useNavigate();
  const toast = useToast();

  const handleLogin = async (e) => {
    e.preventDefault();
    try {
      const res = await api.post('/auth/login', { email, password });

      const safeToken = String(res.data.token);
      const safeUser = JSON.stringify({
        id: String(res.data.user.id),
        name: String(res.data.user.name),
        email: String(res.data.user.email),
        phone: res.data.user.phone ? String(res.data.user.phone) : '',
      });

      localStorage.setItem('token', safeToken);
      localStorage.setItem('user', safeUser);

      try {
        sessionStorage.setItem(
          'pendingToast',
          JSON.stringify({ message: 'Login successful! Welcome back.', type: 'success' })
        );
      } catch {
        // The welcome toast is optional; authentication already succeeded.
      }
      navigate('/dashboard');
      window.location.reload();
    } catch (error) {
      toast.error(error.response?.data?.message || 'Login failed. Check credentials.');
    }
  };

  return (
    <div className="min-h-screen bg-canvas lg:grid lg:grid-cols-2 transition-colors">
      <AuthVisual />
      <div className="relative flex min-h-screen items-center justify-center px-4 py-5">
        <div className="absolute top-4 right-4">
          <ThemeToggle />
        </div>
        <div className="w-full max-w-md bg-card rounded-2xl border border-line p-6">
          <div className="flex flex-col items-center text-center mb-6">
            <div className="w-10 h-10 rounded-xl bg-ink text-canvas flex items-center justify-center mb-3">
              <NotebookPen className="w-5 h-5" />
            </div>
            <h2 className="text-2xl font-semibold text-ink tracking-tight">
              Login to Notes App
            </h2>
            <p className="text-sm text-muted mt-1">
              Welcome back. Sign in to access your workspace.
            </p>
          </div>

          <form onSubmit={handleLogin} className="space-y-3">
            <div>
              <label htmlFor="login-email" className="block text-xs font-medium text-ink mb-1">
                Email address
              </label>
              <div className="relative">
                <Mail className="w-4 h-4 text-muted absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  id="login-email"
                  type="email"
                  placeholder="Email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  required
                  className="w-full pl-10 pr-3.5 h-10 text-sm bg-canvas border border-line rounded-lg text-ink placeholder:text-muted/60 focus:outline-none focus:border-accent focus:ring-2 focus:ring-accent/15 transition"
                />
              </div>
            </div>

            <div>
              <label htmlFor="login-password" className="block text-xs font-medium text-ink mb-1">
                Password
              </label>
              <div className="relative">
                <Lock className="w-4 h-4 text-muted absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  id="login-password"
                  type={showPassword ? 'text' : 'password'}
                  placeholder="Password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  required
                  className="w-full pl-10 pr-10 h-10 text-sm bg-canvas border border-line rounded-lg text-ink placeholder:text-muted/60 focus:outline-none focus:border-accent focus:ring-2 focus:ring-accent/15 transition"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-muted hover:text-ink p-1 cursor-pointer"
                >
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            <button
              type="submit"
              className="w-full h-11 px-4 bg-ink text-canvas hover:opacity-90 text-sm font-medium rounded-lg transition cursor-pointer mt-1"
            >
              Login
            </button>
          </form>

          <p className="text-center text-sm text-muted mt-4">
            Don&apos;t have an account?{' '}
            <Link to="/signup" className="text-accent font-medium hover:underline">
              Signup here
            </Link>
          </p>
        </div>
      </div>
    </div>
  );
};

export default Login;
