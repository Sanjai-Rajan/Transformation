/**
 * routes/health.js
 * GET /api/health — simple server liveness check
 */

const router = require('express').Router();

router.get('/', (req, res) => {
    res.json({
        status:    'ok',
        service:   '3D Transform Lab API',
        uptime:    process.uptime().toFixed(2) + 's',
        timestamp: new Date().toISOString()
    });
});

module.exports = router;
