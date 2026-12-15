import { useState } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import api from '../services/api';
import './Auth.css';

const Login = () => {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  
  const navigate = useNavigate();

  const handleLogin = async (e) => {
    e.preventDefault();
    try {
      const res = await api.post('/auth/login', { email, password });
      
      const safeToken = String(res.data.token);
      const safeUser = JSON.stringify({
        id: String(res.data.user.id),
        name: String(res.data.user.name),
        email: String(res.data.user.email),
        phone: res.data.user.phone ? String(res.data.user.phone) : ""
      });

      localStorage.setItem('token', safeToken);
      localStorage.setItem('user', safeUser);
      
      alert('Login Successful!');
      navigate('/dashboard');
      window.location.reload(); 
    } catch (error) {
      alert(error.response?.data?.message || 'Login failed. Check credentials.');
    }
  };

  return (
    <div className="auth-container">
      <h2 className="auth-title">Login to Notes App</h2>
      
      <form onSubmit={handleLogin} className="auth-form">
        <input 
          type="email" 
          placeholder="Email" 
          value={email} 
          onChange={(e) => setEmail(e.target.value)} 
          required 
          className="auth-input" 
        />
        
        <div className="password-wrapper">
          <input 
            type={showPassword ? "text" : "password"} 
            placeholder="Password" 
            value={password} 
            onChange={(e) => setPassword(e.target.value)} 
            required 
            className="auth-input" 
          />
          <button
            type="button"
            className="eye-icon"
            onClick={() => setShowPassword(!showPassword)}
            aria-label={showPassword ? "Hide password" : "Show password"}
          >
            {showPassword ? "👁️" : "👁️‍🗨️"}
          </button>
        </div>

        <button type="submit" className="auth-btn btn-blue">Login</button>
      </form>
      
      <p className="auth-link-text">
        Don't have an account? <Link to="/signup" className="auth-link">Signup here</Link>
      </p>
    </div>
  );
};

export default Login;