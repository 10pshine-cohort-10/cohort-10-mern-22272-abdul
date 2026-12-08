import { useState } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import api from '../services/api';
import './Auth.css';

const Login = () => {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const navigate = useNavigate();

  const handleLogin = async (e) => {
    e.preventDefault();
    try {
      const res = await api.post('/auth/login', { email, password });
      localStorage.setItem('token', res.data.token);
      localStorage.setItem('user', JSON.stringify(res.data.user));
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
        <input type="email" placeholder="Email" value={email} onChange={(e) => setEmail(e.target.value)} required className="auth-input" />
        <input type="password" placeholder="Password" value={password} onChange={(e) => setPassword(e.target.value)} required className="auth-input" />
        <button type="submit" className="auth-btn btn-blue">Login</button>
      </form>
      <p className="auth-link-text">
        Don't have an account? <Link to="/signup" className="auth-link">Signup here</Link>
      </p>
    </div>
  );
};

export default Login;