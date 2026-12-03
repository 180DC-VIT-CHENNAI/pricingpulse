const express = require('express');
const { requireUser } = require('../services/auth');
const { narrate, VoiceError } = require('../services/voice');
const router = express.Router();

router.post('/narrate', async (req, res) => {
  try {
    requireUser(req);
    const audio = await narrate(req.body && req.body.text);
    res.type('audio/mpeg').set('Cache-Control', 'no-store').send(audio);
  } catch (error) {
    const status = error.status || (error instanceof VoiceError ? 502 : 500);
    res.status(status).json({ error: error.status || error instanceof VoiceError ? error.message : 'Unable to create narration' });
  }
});

module.exports = router;
