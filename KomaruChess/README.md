# KomaruChess

A full-featured chess platform with multiplayer, bots, puzzles, and social features — built with React, Node.js, and Socket.io.

## Features

- ♟️ **Play Online** — Real-time multiplayer with matchmaking (Bullet, Blitz, Rapid, Classical)
- 🤖 **Play vs Bots** — 12+ unique bots with different ratings and personalities
- 🧩 **Puzzles & Puzzle Rush** — Tactical training with rating progression
- 📚 **Learn & Openings** — Interactive lessons and opening explorer
- 👥 **Friends & Social** — Add friends, challenge them, see online status
- 📊 **Leaderboards** — Global rankings per time control
- 🎮 **Game Analysis** — Move classification, evaluation bar, PGN export
- 💬 **In-Game Chat** — Draw offers, resignations, rematches

## Tech Stack

- **Frontend:** React 18, Vite, Tailwind CSS, chess.js, socket.io-client
- **Backend:** Node.js, Express, Socket.io, bcrypt, jsonwebtoken
- **Storage:** JSON file (no database required)
- **Deploy:** Vercel (frontend) + Render (backend)

## Local Development

### Prerequisites
- Node.js 18+
- npm

### Setup

```bash
# Install client dependencies
cd client && npm install

# Install server dependencies
cd ../server && npm install
```

### Run locally

```bash
# Terminal 1: Start server (port 3001)
cd server && npm run dev

# Terminal 2: Start client (port 5173)
cd client && npm run dev
```

Open http://localhost:5173

## Deployment to Production (Free)

### Step 1: Push to GitHub

```bash
cd C:\Users\xxmon\Desktop\Claude Code 2\KomaruChess
git init
git add .
git commit -m "Initial commit: KomaruChess"
# Create repo on GitHub.com, then:
git remote add origin https://github.com/YOUR_USERNAME/komaru-chess.git
git branch -M main
git push -u origin main
```

### Step 2: Deploy Backend to Render

1. Go to [render.com](https://render.com) → Sign up with GitHub
2. Click **"New +"** → **"Web Service"**
3. Connect your `komaru-chess` repository
4. Configure:
   - **Name:** `komaru-chess-server`
   - **Root Directory:** `server`
   - **Build Command:** `npm install`
   - **Start Command:** `node index.js`
   - **Plan:** Free
5. Add Environment Variables:
   - `NODE_ENV` = `production`
   - `PORT` = `10000`
   - `CLIENT_URL` = `https://YOUR_VERCEL_APP.vercel.app` (fill after Step 3)
   - `JWT_SECRET` = (click "Generate" for auto)
6. Click **"Create Web Service"**
7. Wait for deploy → Copy the URL (e.g., `https://komaru-chess-server.onrender.com`)

### Step 3: Deploy Frontend to Vercel

1. Go to [vercel.com](https://vercel.com) → Sign up with GitHub
2. Click **"Add New..."** → **"Project"**
3. Import your `komaru-chess` repository
4. Configure:
   - **Framework Preset:** Vite
   - **Root Directory:** `client`
   - **Build Command:** `npm run build`
   - **Output Directory:** `dist`
5. Add Environment Variable:
   - `VITE_SERVER_URL` = `https://YOUR_RENDER_URL.onrender.com` (from Step 2)
6. Click **"Deploy"**
7. Wait for deploy → Copy the URL (e.g., `https://komaru-chess.vercel.app`)

### Step 4: Connect Them

1. Go back to **Render** → Your service → **Environment**
2. Update `CLIENT_URL` to your Vercel URL
3. Save → Render will auto-redeploy

Done! Your KomaruChess is live at your Vercel URL.

## Project Structure

```
KomaruChess/
├── client/                 # React + Vite frontend
│   ├── src/
│   │   ├── components/     # ChessBoard, Header, Sidebar, GameClock
│   │   ├── context/        # AuthContext
│   │   ├── services/       # api.js, socket.js
│   │   ├── App.jsx
│   │   └── main.jsx
│   ├── index.html
│   ├── package.json
│   ├── vite.config.js
│   ├── tailwind.config.js
│   └── vercel.json
├── server/                 # Node.js + Socket.io backend
│   ├── index.js            # Main server with all routes + sockets
│   ├── package.json
│   └── render.yaml
├── render.yaml             # Render deployment config
├── vercel.json             # Vercel deployment config
├── .gitignore
└── README.md
```

## Color Scheme (Black-White-Blue)

- Background: `#0B0D10`
- Cards: `#14181F`
- Borders: `#1E293B`
- Accent: `#00B4D8`
- Accent Hover: `#90E0EF`
- Board Light: `#E0F2FE`
- Board Dark: `#0284C7`
- Text: `#FFFFFF`
- Text Muted: `#94A3B8`

## License

MIT