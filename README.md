# Notes App — MERN Stack

Cohort 10 — MERN (Node.js + Express + MongoDB + React) assignment for **Abdul Wasay Ali**.

A full-stack notes application that lets authenticated users create, edit, organize, export, import, and sync personal notes in real time across tabs and devices.

## Features

### Core Requirements
- **Authentication & Authorization:** Signup, login, logout, password hashing (`bcryptjs`), and JWT-protected API routes.
- **Note Management (CRUD):** Create, read, update, and delete user-specific notes.
- **Rich Text Editor:** Format notes with headings, bold, italic, underline, links, and lists using `react-quill-new`, sanitized with `DOMPurify`.
- **Database:** MongoDB with Mongoose models (`User`, `Note`).
- **Logging:** Structured HTTP and application logging with `pino` and `pino-http`.
- **Global Error Handling:** Centralized `notFound` and `errorHandler` middleware.
- **Unit & Integration Testing:** Mocha/Chai + `c8` coverage (backend) and Jest + React Testing Library (frontend).
- **Code Quality & CI/CD:** ESLint, GitHub Actions, SonarCloud analysis, and CodeRabbit PR reviews.

### Optional & Extra Enhancements
- **Real-time Updates:** Live note sync across tabs/devices via Socket.IO with JWT authentication and user-specific rooms.
- **Search & Sort:** Search by title, plain-text content, or tags; sort by newest or oldest first.
- **Multi-format Export & Import:** Export notes to PDF (`jsPDF`), Word (`.doc`), or JSON backup; export single notes to PDF; import notes from JSON with validation and reporting.
- **Organization:** Pin/unpin notes, add tags (up to 10 per note), and assign color labels (`none`, `rose`, `amber`, `emerald`, `sky`, `violet`).
- **Trash & Restore:** Soft-delete notes into Trash, restore them, or permanently delete them.
- **UI & UX Polish:** Espresso & Cream light/dark mode (`localStorage`), responsive left sidebar layout, grid/list view toggle, animated Toast notifications, accessible `ConfirmModal` and `ProfileModal` with focus trapping, live word/character count, timestamps, and account-scoped draft auto-save.

## Tech Stack

- **Backend:** Node.js, Express 5, MongoDB, Mongoose, JWT, `bcryptjs`, Socket.IO, Helmet, CORS, Pino
- **Frontend:** React 19, Vite, React Router, Tailwind CSS v4, Lucide React, Axios, ReactQuill (`react-quill-new`), DOMPurify, `jsPDF`, Socket.IO Client
- **Testing & Quality:** Mocha, Chai, `c8`, Jest, React Testing Library, ESLint, SonarCloud, GitHub Actions

## Project Structure

```text
cohort-10-mern-22272-abdul/
├── .github/workflows/build.yml   # CI workflow (MongoDB, backend tests, SonarCloud)
├── sonar-project.properties      # SonarCloud configuration
├── backend/
│   ├── config/                   # Database connection and Pino logger
│   ├── controllers/              # Route handlers (auth, notes, health)
│   ├── middleware/               # Auth verification and global error handling
│   ├── models/                   # Mongoose schemas (User, Note)
│   ├── routes/                   # Express API routes
│   ├── tests/                    # Mocha/Chai API tests
│   ├── .env.example
│   └── server.js                 # Express + Socket.IO entry point
└── frontend/
    ├── public/favicon.svg        # App icon
    ├── src/
    │   ├── components/           # Sidebar, NoteCard, NoteEditorModal, ProfileModal, ConfirmModal, Toast, ThemeToggle, AuthVisual
    │   ├── hooks/                # useFocusTrap
    │   ├── pages/                # Login, Signup, Dashboard, NotFound (+ Jest tests)
    │   ├── services/             # Axios API client
    │   └── utils/                # noteHelpers, pdf (+ pdf.test.js), pdfFonts
    ├── .env.example
    └── vite.config.js
```

## Getting Started

### Prerequisites
- Node.js 20+
- MongoDB running locally (or a MongoDB connection URI)

### 1. Clone the repository
```bash
git clone https://github.com/AbdulWasayAli/cohort-10-mern-22272-abdul.git
cd cohort-10-mern-22272-abdul
```

### 2. Backend Setup
```bash
cd backend
npm install
cp .env.example .env
```

Update `backend/.env`:
```env
PORT=5000
LOG_LEVEL=info
MONGODB_URI=mongodb://127.0.0.1:27017/notes-app
MONGODB_URI_TEST=mongodb://127.0.0.1:27017/notes-app-test
JWT_SECRET=your_secret_key_here
```

Start the backend server:
```bash
npm run dev
```

### 3. Frontend Setup
Open a new terminal:
```bash
cd frontend
npm install
cp .env.example .env
```

Update `frontend/.env`:
```env
VITE_API_URL=http://localhost:5000/api
```

Start the frontend dev server:
```bash
npm run dev
```

Open `http://localhost:5173` in your browser.

## API Endpoints

### Health
| Method | Endpoint | Auth | Description |
|---|---|---|---|
| `GET` | `/health` | No | Server health check |

### Auth (`/api/auth`)
| Method | Endpoint | Auth | Description |
|---|---|---|---|
| `POST` | `/api/auth/signup` | No | Register a new user |
| `POST` | `/api/auth/login` | No | Authenticate user and return JWT |

### Notes (`/api/notes`)
| Method | Endpoint | Auth | Description |
|---|---|---|---|
| `GET` | `/api/notes` | Yes | Get active notes (pinned first) |
| `GET` | `/api/notes/trash` | Yes | Get trashed notes |
| `POST` | `/api/notes` | Yes | Create a new note |
| `PUT` | `/api/notes/:id` | Yes | Update a note |
| `PATCH` | `/api/notes/:id/pin` | Yes | Pin or unpin a note |
| `PATCH` | `/api/notes/:id/trash` | Yes | Move a note to Trash (soft delete) |
| `PATCH` | `/api/notes/:id/restore` | Yes | Restore a note from Trash |
| `DELETE` | `/api/notes/:id` | Yes | Move a note to Trash |
| `DELETE` | `/api/notes/:id/permanent` | Yes | Permanently delete a trashed note |

## Running Tests & Quality Checks

### Backend
```bash
cd backend
npm test
```

### Frontend
```bash
cd frontend
npm test
npm run lint
npm run build
```

## Socket.IO Events
Authenticated clients join a user-specific room and receive live updates:
- `note:created`
- `note:updated`
- `note:trashed`
- `note:restored`
- `note:deleted`
