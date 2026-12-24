import { useState } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { NotebookPen, User, Mail, Phone, Lock, Eye, EyeOff } from 'lucide-react';
import api from '../services/api';
import { useToast } from '../components/Toast';
import ThemeToggle from '../components/ThemeToggle';
import AuthVisual from '../components/AuthVisual';

const Signup = () => {
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  const navigate = useNavigate();
  const toast = useToast();

  const handleSignup = async (e) => {
    e.preventDefault();

    const nameRegex = /^[a-zA-Z\s]+$/;
    if (!nameRegex.test(name)) {
      toast.error('Name should only contain letters and spaces.');
      return;
    }

    const phoneRegex = /^03[0-9]{9}$/;
    if (!phoneRegex.test(phone)) {
      toast.error('Enter a valid 11-digit phone number starting with 03.');
      return;
    }

    if (password.length < 8) {
      toast.error('Password must be at least 8 characters long.');
      return;
    }

    try {
      await api.post('/auth/signup', { name, email, phone, password });
      toast.success('Account created! Please login.');
      navigate('/login');
    } catch (error) {
      toast.error(error.response?.data?.message || 'Signup failed');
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
              Create an Account
            </h2>
            <p className="text-sm text-muted mt-1">
              Start organizing your personal notes securely.
            </p>
          </div>

          <form onSubmit={handleSignup} className="space-y-3">
            <div>
              <label htmlFor="signup-name" className="block text-xs font-medium text-ink mb-1">
                Full Name
              </label>
              <div className="relative">
                <User className="w-4 h-4 text-muted absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  id="signup-name"
                  type="text"
                  placeholder="Full Name (Letters only)"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  required
                  className="w-full pl-10 pr-3.5 h-10 text-sm bg-canvas border border-line rounded-lg text-ink placeholder:text-muted/60 focus:outline-none focus:border-accent focus:ring-2 focus:ring-accent/15 transition"
                />
              </div>
            </div>

            <div>
              <label htmlFor="signup-email" className="block text-xs font-medium text-ink mb-1">
                Email address
              </label>
              <div className="relative">
                <Mail className="w-4 h-4 text-muted absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  id="signup-email"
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
              <label htmlFor="signup-phone" className="block text-xs font-medium text-ink mb-1">
                Phone Number
              </label>
              <div className="relative">
                <Phone className="w-4 h-4 text-muted absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  id="signup-phone"
                  type="tel"
                  placeholder="Phone Number (03XXXXXXXXX)"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  required
                  className="w-full pl-10 pr-3.5 h-10 text-sm bg-canvas border border-line rounded-lg text-ink placeholder:text-muted/60 focus:outline-none focus:border-accent focus:ring-2 focus:ring-accent/15 transition"
                />
              </div>
            </div>

            <div>
              <label htmlFor="signup-password" className="block text-xs font-medium text-ink mb-1">
                Password
              </label>
              <div className="relative">
                <Lock className="w-4 h-4 text-muted absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  id="signup-password"
                  type={showPassword ? 'text' : 'password'}
                  placeholder="Password (min 8 chars)"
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
              Signup
            </button>
          </form>

          <p className="text-center text-sm text-muted mt-4">
            Already have an account?{' '}
            <Link to="/login" className="text-accent font-medium hover:underline">
              Login here
            </Link>
          </p>
        </div>
      </div>
    </div>
  );
};

export default Signup;
