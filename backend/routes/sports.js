const express = require('express');
const { SPORTS, GENERIC, FORMAT_LABELS } = require('../config/sports');

const router = express.Router();

router.get('/', (req, res) => {
  res.json({ sports: SPORTS, generic: GENERIC, formats: FORMAT_LABELS });
});

module.exports = router;