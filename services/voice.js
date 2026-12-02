class VoiceError extends Error {}

async function narrate(text) {
  throw new Error('not implemented');
}

module.exports = { narrate, VoiceError };
