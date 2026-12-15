import { Link } from 'react-router-dom';
import './Auth.css';

const NotFound = () => {
  return (
    <div className="auth-container notfound-container">
      <h1 className="notfound-code">404</h1>
      <h2 className="notfound-title">Page Not Found</h2>
      <p className="notfound-text">
        Oops! The page you are looking for does not exist.
      </p>
      <Link to="/" className="auth-btn btn-blue notfound-btn">
        Go Back to Home
      </Link>
    </div>
  );
};

export default NotFound;