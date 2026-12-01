# BloodConnect

**Tagline:** *"Find Blood. Connect Donors. Save Lives."*

BloodConnect is a full-stack emergency blood donor and verified blood bank coordination platform designed to connect patients/families, voluntary blood donors, administrator-verified licensed blood banks, hospitals, and platform administrators.

> **Important Medical & Non-Commercial Notice:**  
> BloodConnect is strictly non-commercial and does **not** operate as a blood-selling marketplace. Blood collection, donor medical screening, compatibility cross-matching, storage, and transfusion remain exclusively under licensed blood banks and qualified medical professionals. Donor availability or request acceptance expresses voluntary willingness only—never medical eligibility or blood compatibility.

---

## Technology Stack

- **Frontend:** React 18, Vite, React Router v6, Tailwind CSS, Axios, Lucide React, Socket.IO Client, Leaflet + OpenStreetMap (`react-leaflet`)
- **Backend:** Node.js, Express.js, Socket.IO, JWT (`jsonwebtoken`), `bcryptjs`, Zod validation, Helmet, CORS, `express-rate-limit`, Multer, Cloudinary (optional), Nodemailer (optional)
- **Python Real-Time Intelligence Service:** Python 3, FastAPI, Uvicorn, Motor (async MongoDB), Pydantic, WebSockets (`/ws/live-intel`)
- **Database:** MongoDB + Mongoose ODM + Motor (supports persistent local MongoDB / MongoDB Atlas URI, or `USE_IN_MEMORY_DB=true` for offline demos)
- **Testing:** Vitest, Supertest, `mongodb-memory-server`, React Testing Library, Pytest

---

## Project Structure & Key Files

```text
BloodConnect/
├── backend/
│   ├── config/
│   │   ├── constants.js          # Blood groups, components, roles, request statuses, ABO/Rh map
│   │   └── db.js                 # MongoDB connection (supports MONGO_URI & dev USE_IN_MEMORY_DB)
│   ├── controllers/              # Route business logic for auth, donors, bloodBanks, hospitals, requests, admin, notifications, complaints
│   ├── middleware/
│   │   ├── auth.js               # JWT cookie/Bearer verification & role-based authorization
│   │   ├── errorHandler.js       # Central error handler & async wrapper
│   │   ├── rateLimiters.js       # Rate limiting for general API, auth, and emergency requests
│   │   ├── upload.js             # Multer memory upload validation (PDF/JPG/PNG/WEBP <= 5MB)
│   │   └── validate.js           # Zod request body validation
│   ├── models/                   # 11 Mongoose models: User, DonorProfile, BloodBank, Hospital, BloodInventory,
│   │                             # EmergencyRequest, Notification, DonationRecord, VerificationDocument, Complaint, AuditLog
│   ├── routes/                   # Modular Express REST routers
│   ├── services/                 # Audit logging, OTP generation/hashing, notification dispatch, Cloudinary/local secure file storage
│   ├── sockets/index.js          # Authenticated Socket.IO server & room-scoped real-time events
│   ├── utils/
│   │   ├── geo.js                # Haversine distance & coarse (~1km) donor coordinate rounding
│   │   ├── jwt.js                # JWT sign/verify helpers
│   │   └── seed.js               # Clearly labelled sample data seeder for local demos
│   ├── tests/api.test.js         # End-to-end backend & Socket.IO integration tests
│   ├── app.js                    # Express app factory
│   ├── server.js                 # HTTP + Socket.IO server entrypoint
│   └── .env.example              # Backend environment variable template (no real secrets)
├── frontend/
│   ├── src/
│   │   ├── components/           # Navbar, Footer, MapView (OpenStreetMap), StatusBadge, ConfirmDialog, ProtectedRoute
│   │   ├── context/              # AuthContext, SocketContext, LanguageContext (English & Telugu)
│   │   ├── layouts/MainLayout.jsx
│   │   ├── pages/                # All 19 pages (Landing, About, How It Works, Register, Login, 5 Role Dashboards,
│   │   │                         # Find Donors, Find Blood Banks, Create Request, Request Tracking, Profile, Notifications, Contact, Privacy, Terms)
│   │   ├── services/             # Axios API client & shared constants
│   │   └── styles/index.css
│   ├── vercel.json               # SPA rewrite rule for Vercel
│   └── .env.example              # Frontend environment variable template
└── README.md
```

---

## Local Setup Instructions

### Prerequisites
- Node.js 20+ and npm
- MongoDB (local MongoDB Community Server, MongoDB Atlas URI, or `USE_IN_MEMORY_DB=true` for temporary offline demos)

### 1. Configure Backend
```bash
cd backend
cp .env.example .env
# Edit backend/.env with your MONGO_URI and a strong JWT_SECRET (min 16 chars)
# For quick local testing without installing MongoDB, set USE_IN_MEMORY_DB=true
npm install
```

Optionally seed sample demonstration data (clearly labelled as sample records):
```bash
npm run seed
```

Start the backend server:
```bash
npm run dev
```

### 2. Configure Frontend
```bash
cd frontend
cp .env.example .env
npm install
npm run dev
```
Open `http://localhost:5173`.

### 3. Start Python FastAPI Real-Time Intelligence Service
```bash
cd python-service
python -m venv .venv
# Windows: .venv\Scripts\activate  |  macOS/Linux: source .venv/bin/activate
pip install -r requirements.txt
cp .env.example .env
# Set MONGO_URI to your persistent MongoDB / Atlas connection string
uvicorn app.main:app --host 0.0.0.0 --port 8000 --reload
```

---

## Running Tests

### Backend Integration Tests (API, Permissions, Inventory, Workflow, Socket.IO)
```bash
cd backend
npm test
```

### Python FastAPI & Analytics Tests
```bash
cd python-service
.venv\Scripts\python.exe -m pytest -v
```

### Frontend Tests & Production Build
```bash
cd frontend
npm test
npm run build
```

---

## Deployment Guide (Render + Vercel)

### Backend on Render
1. Create a new **Web Service** on Render pointing to the `backend/` root directory.
2. **Build Command:** `npm install`
3. **Start Command:** `npm start`
4. Set environment variables in Render Dashboard:
   - `NODE_ENV=production`
   - `MONGO_URI=<your MongoDB Atlas connection string>`
   - `JWT_SECRET=<strong 64-character random string>`
   - `CLIENT_URL=https://<your-vercel-app>.vercel.app`
   - Optional: `SMTP_*`, `SMS_PROVIDER_API_KEY`, `CLOUDINARY_*`

### Frontend on Vercel
1. Import the repository on Vercel and set **Root Directory** to `frontend`.
2. **Framework Preset:** Vite (`npm run build`, output `dist`).
3. Set environment variables in Vercel:
   - `VITE_API_URL=https://<your-render-service>.onrender.com/api`
   - `VITE_SOCKET_URL=https://<your-render-service>.onrender.com`
4. `frontend/vercel.json` is preconfigured for React Router SPA routes.

---

## MVP Notice
This MVP has been engineered with security best practices (bcrypt hashing, JWT auth, RBAC, Helmet, rate limiting, audit logs, donor privacy rounding). Before live clinical deployment, perform external penetration testing, institutional licensing verification, and regulatory compliance review.
