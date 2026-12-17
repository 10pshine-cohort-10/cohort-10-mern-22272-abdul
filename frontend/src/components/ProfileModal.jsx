import './ProfileModal.css';

const ProfileModal = ({ user, notesCount, onClose, onLogout }) => {
  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal-content" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <h3>User Profile</h3>
          <button type="button" onClick={onClose} className="modal-close-btn">
            &times;
          </button>
        </div>
        <div className="modal-body">
          <p><strong>Name:</strong> {user?.name || 'User'}</p>
          <p><strong>Email:</strong> {user?.email || 'N/A'}</p>
          <p><strong>Total Notes:</strong> {notesCount}</p>
        </div>
        <div className="modal-footer">
          <button type="button" onClick={onLogout} className="logout-btn">
            Logout
          </button>
          <button type="button" onClick={onClose} className="submit-btn btn-secondary">
            Close
          </button>
        </div>
      </div>
    </div>
  );
};

export default ProfileModal;
