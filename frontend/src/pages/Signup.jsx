import { useState } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import api from '../services/api';
import './Auth.css';

const Signup = () => {
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  
  const navigate = useNavigate();

  const handleSignup = async (e) => {
    e.preventDefault();
    
    const nameRegex = /^[a-zA-Z\s]+$/;
    if (!nameRegex.test(name)) {
      alert("Name should only contain letters and spaces. Numbers are not allowed.");
      return;
    }

    const phoneRegex = /^03[0-9]{9}$/;
    if (!phoneRegex.test(phone)) {
      alert("Please enter a valid 11-digit phone number starting with 03 (e.g., 03001234567).");
      return;
    }

    if (password.length < 8) {
      alert("Password must be at least 8 characters long.");
      return;
    }

    try {
      await api.post('/auth/signup', { name, email, phone, password });
      alert('Signup Successful! Please login now.');
      navigate('/login');
    } catch (error) {
      alert(error.response?.data?.message || 'Signup failed');
    }
  };

  return (
    <div className="auth-container">
      <h2 className="auth-title">Create an Account</h2>
      
      <form onSubmit={handleSignup} className="auth-form">
        
        <input 
          type="text" 
          placeholder="Full Name (Letters only)" 
          value={name} 
          onChange={(e) => setName(e.target.value)} 
          required 
          className="auth-input" 
        />
        
        <input 
          type="email" 
          placeholder="Email" 
          value={email} 
          onChange={(e) => setEmail(e.target.value)} 
          required 
          className="auth-input" 
        />
        
        <input 
          type="tel" 
          placeholder="Phone Number (03XXXXXXXXX)" 
          value={phone} 
          onChange={(e) => setPhone(e.target.value)} 
          required 
          className="auth-input" 
        />
        
        <div className="password-wrapper">
          <input 
            type={showPassword ? "text" : "password"} 
            placeholder="Password (min 8 chars)" 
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

        <button type="submit" className="auth-btn btn-green">Signup</button>
      </form>
      
      <p className="auth-link-text">
        Already have an account? <Link to="/login" className="auth-link">Login here</Link>
      </p>
    </div>
  );
};

export default Signup;