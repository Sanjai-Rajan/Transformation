/**
 * routes/transforms.js
 * CRUD for transformation configurations (stored as JSON files)
 *
 * Endpoints:
 *   GET    /api/transforms         — list all saved configs
 *   GET    /api/transforms/:id     — get one config by ID
 *   POST   /api/transforms         — save a new config
 *   DELETE /api/transforms/:id     — delete a config
 */

const router = require('express').Router();
const fs     = require('fs');
const path   = require('path');
const { v4: uuid } = require('uuid');

/* ── Storage directory ─────────────────── */
const DATA_DIR = path.join(__dirname, '..', 'data', 'transforms');

// Create folder if it doesn't exist yet
if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
}

/* ── Helpers ───────────────────────────── */

/** Read a single transform file by ID. Returns null if not found. */
function readTransform(id) {
    const file = path.join(DATA_DIR, `${id}.json`);
    if (!fs.existsSync(file)) return null;
    return JSON.parse(fs.readFileSync(file, 'utf8'));
}

/** Write a transform record to disk. */
function writeTransform(id, record) {
    const file = path.join(DATA_DIR, `${id}.json`);
    fs.writeFileSync(file, JSON.stringify(record, null, 2));
}

/* ── GET /api/transforms ────────────────
   Returns a summary list of all saved configs.
─────────────────────────────────────────── */
router.get('/', (req, res) => {
    const files = fs.readdirSync(DATA_DIR).filter(f => f.endsWith('.json'));

    const list = files.map(f => {
        const data = JSON.parse(fs.readFileSync(path.join(DATA_DIR, f), 'utf8'));
        return {
            id:        data.id,
            name:      data.name,
            createdAt: data.createdAt
        };
    });

    res.json({ count: list.length, transforms: list });
});

/* ── GET /api/transforms/:id ────────────
   Returns one full config with its state.
─────────────────────────────────────────── */
router.get('/:id', (req, res) => {
    const data = readTransform(req.params.id);
    if (!data) return res.status(404).json({ error: 'Transform not found' });
    res.json(data);
});

/* ── POST /api/transforms ───────────────
   Save a new configuration.

   Request body (JSON):
   {
     "name":  "My Config",      ← optional label
     "state": {                  ← required
       "tx": 0, "ty": 0, "tz": 0,
       "rx": 0, "ry": 0, "rz": 0,
       "sx": 1, "sy": 1, "sz": 1
     }
   }
─────────────────────────────────────────── */
router.post('/', (req, res) => {
    const { name, state } = req.body;

    // Validate
    if (!state) {
        return res.status(400).json({ error: 'Missing required field: state' });
    }

    const requiredKeys = ['tx','ty','tz','rx','ry','rz','sx','sy','sz'];
    const missing = requiredKeys.filter(k => !(k in state));
    if (missing.length > 0) {
        return res.status(400).json({ error: `Missing state keys: ${missing.join(', ')}` });
    }

    // Build and save record
    const id = uuid();
    const record = {
        id,
        name:      name || `Config_${id.slice(0, 6)}`,
        createdAt: new Date().toISOString(),
        state
    };

    writeTransform(id, record);
    res.status(201).json({ message: 'Saved successfully', id, record });
});

/* ── DELETE /api/transforms/:id ─────────
   Remove a saved config by ID.
─────────────────────────────────────────── */
router.delete('/:id', (req, res) => {
    const file = path.join(DATA_DIR, `${req.params.id}.json`);
    if (!fs.existsSync(file)) {
        return res.status(404).json({ error: 'Transform not found' });
    }
    fs.unlinkSync(file);
    res.json({ message: 'Deleted successfully', id: req.params.id });
});

module.exports = router;
