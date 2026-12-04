# AI Chatbot Application

Real-time AI chatbot web application built with **Next.js (Pages Router)**, **Tailwind CSS**, **Express.js**, **Socket.io**, **MongoDB**, and the **OpenAI API**.

## Architecture

```text
/
├── frontend/                 # Next.js + Tailwind CSS client
│   ├── pages/                # index, login, register, settings, admin
│   ├── components/           # AuthProvider, Sidebar, MessageBubble, ChatComposer
│   ├── services/             # REST API client & Socket.io client
│   ├── styles/               # Tailwind globals
│   └── utils/                # Formatting & tone helpers
│
└── backend/                  # Express.js + Socket.io server
    ├── config/               # Environment & MongoDB connection
    ├── models/               # User, Conversation, Message Mongoose schemas
    ├── controllers/          # Auth, chat, and admin analytics handlers
    ├── middleware/           # JWT cookie auth, rate limiters, error handler
    ├── routes/               # /api/auth, /api/chat, /api/admin
    ├── services/             # OpenAI integration (with TTL cache) & chat service
    ├── socket.js             # Authenticated Socket.io server
    └── tests/                # Backend unit tests
```

## Setup

### 1. Backend

```bash
cd backend
cp .env.example .env
npm install
```

Fill in `backend/.env`:
- `MONGODB_URI`: MongoDB Atlas connection string (or local `mongodb://127.0.0.1:27017/chatbot_app`)
- `JWT_SECRET`: Long random secret string
- `OPENAI_API_KEY`: Your OpenAI API key (`gpt-4o-mini` is used by default; configurable via `OPENAI_MODEL`)
- `ADMIN_EMAILS`: Optional comma-separated list of admin emails (the first registered user is also granted admin role automatically)

Start the backend server:

```bash
npm run dev
```

### 2. Frontend

```bash
cd frontend
cp .env.example .env.local
npm install
npm run dev
```

Open `http://localhost:3000`.

## API Overview

| Method | Endpoint | Description |
| --- | --- | --- |
| `POST` | `/api/auth/register` | Create account and set HTTP-only JWT cookie |
| `POST` | `/api/auth/login` | Authenticate user and set JWT cookie |
| `POST` | `/api/auth/logout` | Clear session cookie |
| `GET` | `/api/auth/me` | Return authenticated user profile & preferences |
| `PATCH` | `/api/auth/preferences` | Update bot name, theme (`light`/`dark`), default tone, custom instructions |
| `GET` | `/api/documents` | List uploaded Knowledge Base documents |
| `POST` | `/api/documents` | Upload and index `.pdf`, `.txt`, or `.md` file for RAG |
| `DELETE` | `/api/documents/:documentId` | Remove a document and its indexed sections |
| `GET` | `/api/chat/conversations` | List user conversations |
| `POST` | `/api/chat/conversations` | Create conversation |
| `GET` | `/api/chat/conversations/:id` | Fetch conversation and message history |
| `PATCH` | `/api/chat/conversations/:id` | Rename conversation or change tone |
| `DELETE` | `/api/chat/conversations/:id` | Delete conversation and its messages |
| `POST` | `/api/chat/messages` | Send message (REST fallback; Socket.io `chat:send` is primary) |
| `POST` | `/api/chat/translate` | Translate a message into a target language |
| `PATCH` | `/api/chat/messages/:id/rating` | Rate assistant reply (`up`/`down`) with optional note |
| `GET` | `/api/integrations/events` | List scheduled calendar events |
| `DELETE` | `/api/integrations/events/:id` | Delete a scheduled event |
| `GET` | `/api/integrations/events/:id/ics` | Download `.ics` calendar invite |
| `GET` | `/api/admin/analytics` | Admin-only usage, latency, and feedback metrics |

## Deployment

### 1. Push to GitHub
- Ensure `.env` and `.env.local` are ignored (handled by `.gitignore`).
- Commit and push this repository to GitHub.

### 2. Backend on Render (using `render.yaml` or Web Service)
- Create a new **Web Service** (or **Blueprint**) from your GitHub repo (`rootDir: backend`, build: `npm install`, start: `npm start`).
- Set environment variables:
  - `NODE_ENV=production`
  - `MONGODB_URI` (MongoDB Atlas URI — allow `0.0.0.0/0` in Atlas Network Access so Render can connect)
  - `JWT_SECRET` (long random secret)
  - `OPENAI_API_KEY`, `OPENAI_MODEL`, `OPENAI_BASE_URL`
  - `CLIENT_URL` (your Vercel URL, e.g. `https://koogu-chat.vercel.app`)
- Verify health check at `https://<your-backend>.onrender.com/api/health`.

### 3. Frontend on Vercel
- Import the same GitHub repo on Vercel with **Root Directory** set to `frontend`.
- Add environment variable:
  - `NEXT_PUBLIC_API_URL=https://<your-backend>.onrender.com`
- Deploy, then copy your live Vercel URL back into `CLIENT_URL` on Render.
