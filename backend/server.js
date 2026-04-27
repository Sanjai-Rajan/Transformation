/**
 * server.js — CGA Transform Lab · Express Backend
 *
 * Responsibilities:
 *   - Serve the frontend (static files)
 *   - Expose REST API for saving / loading transformation configs
 *
 * API Base: http://localhost:3000/api
 */

require('dotenv').config();

const express = require('express');
const cors    = require('cors');
const path    = require('path');

const healthRouter    = require('./routes/health');
const transformRouter = require('./routes/transforms');

const app  = express();
const PORT = process.env.PORT || 3000;

/* ─────────────────────────────────────────
   MIDDLEWARE
───────────────────────────────────────── */
app.use(cors());                    // allow requests from any origin
app.use(express.json());            // parse JSON request bodies
app.use(express.urlencoded({ extended: false }));

/* ─────────────────────────────────────────
   SERVE FRONTEND (static files)
   Points one level up → CGA/frontend/
───────────────────────────────────────── */
const FRONTEND_DIR = path.join(__dirname, '..', 'frontend');
app.use(express.static(FRONTEND_DIR));

/* ─────────────────────────────────────────
   API ROUTES
───────────────────────────────────────── */
app.use('/api/health',     healthRouter);     // GET  /api/health
app.use('/api/transforms', transformRouter);  // CRUD /api/transforms

/* ─────────────────────────────────────────
   FALLBACK — serve index.html for any
   unmatched route (SPA support)
───────────────────────────────────────── */
app.get('*', (req, res) => {
    res.sendFile(path.join(FRONTEND_DIR, 'index.html'));
});

/* ─────────────────────────────────────────
   START
───────────────────────────────────────── */
app.listen(PORT, () => {
    console.log('\n  ┌─────────────────────────────────────┐');
    console.log(`  │  CGA Transform Lab — Backend Ready  │`);
    console.log(`  │  http://localhost:${PORT}               │`);
    console.log('  └─────────────────────────────────────┘\n');
});
