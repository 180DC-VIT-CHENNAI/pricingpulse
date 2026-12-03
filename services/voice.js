class VoiceError extends Error {
  constructor(message, status = 502) {
    super(message);
    this.name = 'VoiceError';
    this.status = status;
  }
}

async function narrate(text) {
  if (typeof text !== 'string' || !text.trim() || text.length > 2000) {
    throw new VoiceError('Narration text must contain 1–2000 characters', 400);
  }
  const apiKey = process.env.ELEVENLABS_API_KEY;
  if (!apiKey) throw new VoiceError('Voice narration is not configured', 503);
  if (typeof fetch !== 'function') throw new VoiceError('This server needs a Node.js version with built-in fetch', 503);

  const baseUrl = process.env.ELEVENLABS_BASE_URL || 'https://api.elevenlabs.io';
  const voiceId = process.env.ELEVENLABS_VOICE_ID || 'JBFqnCBsd6RMkjVDRZzb';
  let endpoint;
  try {
    const base = new URL(baseUrl);
    if (base.protocol !== 'https:' && base.protocol !== 'http:') throw new Error('unsupported protocol');
    endpoint = `${base.origin}${base.pathname.replace(/\/$/, '')}/v1/text-to-speech/${encodeURIComponent(voiceId)}`;
  } catch (_) {
    throw new VoiceError('ElevenLabs base URL is invalid', 503);
  }

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 30000);
  if (typeof timeout.unref === 'function') timeout.unref();
  try {
    const response = await fetch(endpoint, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        'xi-api-key': apiKey,
        accept: 'audio/mpeg'
      },
      body: JSON.stringify({ text: text.trim(), model_id: 'eleven_multilingual_v2' }),
      signal: controller.signal
    });
    if (!response.ok) throw new VoiceError(`ElevenLabs request failed with status ${response.status}`);
    const audio = Buffer.from(await response.arrayBuffer());
    if (!audio.length) throw new VoiceError('ElevenLabs returned an empty audio response');
    return audio;
  } catch (error) {
    if (error instanceof VoiceError) throw error;
    if (error.name === 'AbortError') throw new VoiceError('ElevenLabs request timed out');
    throw new VoiceError('Unable to reach ElevenLabs');
  } finally {
    clearTimeout(timeout);
  }
}

module.exports = { narrate, VoiceError };
