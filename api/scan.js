/* ==========================================================================
   CarDesk US — Gas Receipt & MPG Tracker
   api/scan.js (Vercel Serverless Function — Zero Dependencies)
   - Keeps GEMINI_API_KEY 100% hidden on Vercel servers
   - Extracts ONLY: date, gallons, total ($), station (ZERO AI math)
   - Never stores or logs receipt images (Cache-Control: no-store)
   ========================================================================== */

const ALLOWED_MIME_TYPES = new Set([
  'image/jpeg',
  'image/jpg',
  'image/png',
  'image/webp',
  'image/heic',
  'image/heif'
]);

// Lightweight per-instance rate limit (25 scans per 15 mins per IP)
const RATE_WINDOW_MS = 15 * 60 * 1000;
const RATE_MAX_REQ = 25;
const rateBucket = new Map();

function checkRateLimit(ip) {
  const now = Date.now();
  const record = rateBucket.get(ip);

  if (!record || now > record.resetAt) {
    rateBucket.set(ip, { count: 1, resetAt: now + RATE_WINDOW_MS });
    return true;
  }

  if (record.count >= RATE_MAX_REQ) {
    return false;
  }

  record.count += 1;
  return true;
}

module.exports = async function handler(req, res) {
  // Never cache receipt extraction responses on edge/browser
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
  res.setHeader('Content-Type', 'application/json; charset=utf-8');

  if (req.method === 'OPTIONS') {
    res.setHeader('Allow', 'POST, OPTIONS');
    return res.status(204).end();
  }

  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST, OPTIONS');
    return res.status(405).json({ error: 'Method not allowed. Use POST.' });
  }

  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    return res.status(503).json({
      error: 'AI receipt scanner is warming up. Please add GEMINI_API_KEY in Vercel Environment Variables.'
    });
  }

  // Basic IP rate check
  const forwarded = req.headers['x-forwarded-for'];
  const clientIp =
    (typeof forwarded === 'string' ? forwarded.split(',')[0].trim() : '') ||
    req.socket?.remoteAddress ||
    'unknown';

  if (!checkRateLimit(clientIp)) {
    return res.status(429).json({
      error: 'Too many scans in a short time. Please wait a few minutes or enter values manually.'
    });
  }

  // Parse request body safely
  let body = req.body;
  if (typeof body === 'string') {
    try {
      body = JSON.parse(body);
    } catch {
      return res.status(400).json({ error: 'Invalid JSON payload.' });
    }
  }

  const imageBase64 = typeof body?.imageBase64 === 'string' ? body.imageBase64.trim() : '';
  const rawMime = typeof body?.mimeType === 'string' ? body.mimeType.trim().toLowerCase() : 'image/jpeg';
  const mimeType = rawMime === 'image/jpg' ? 'image/jpeg' : rawMime;

  if (!imageBase64) {
    return res.status(400).json({ error: 'Missing receipt image data.' });
  }

  if (!ALLOWED_MIME_TYPES.has(mimeType)) {
    return res.status(400).json({ error: 'Unsupported image format. Use JPG, PNG, or WEBP.' });
  }

  // Reject overly large payloads (> ~3.5 MB base64)
  if (imageBase64.length > 4_800_000) {
    return res.status(413).json({ error: 'Image is too large. Please try a smaller photo.' });
  }

  const extractionPrompt = [
    'You are an ultra-accurate US gas station receipt OCR extractor.',
    'Extract ONLY these 4 fields from the receipt image and return strict JSON with no markdown or commentary:',
    '{"date":"YYYY-MM-DD","gallons":number,"total":number,"station":"string"}',
    'Rules:',
    '1. "date": Purchase date formatted strictly as YYYY-MM-DD. If unreadable, return "".',
    '2. "gallons": Total fuel volume pumped in US gallons as a positive number (e.g., 12.456). If unreadable, return null.',
    '3. "total": Final total dollar amount paid in USD as a positive number (e.g., 46.80). Prefer fuel sale total over loyalty points or change due. If unreadable, return null.',
    '4. "station": Clean gas station brand/name (e.g., "Shell", "Costco Gas", "Chevron", "Exxon", "QuikTrip"). Max 40 characters. If unreadable, return "Gas Station".',
    '5. NEVER calculate MPG, taxes, or price per gallon. Only extract what is printed on the receipt.'
  ].join('\n');

  try {
    const geminiUrl = `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${encodeURIComponent(apiKey)}`;

    const upstreamRes = await fetch(geminiUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        contents: [
          {
            parts: [
              { text: extractionPrompt },
              {
                inline_data: {
                  mime_type: mimeType,
                  data: imageBase64
                }
              }
            ]
          }
        ],
        generationConfig: {
          temperature: 0,
          maxOutputTokens: 256,
          responseMimeType: 'application/json'
        }
      })
    });

    if (!upstreamRes.ok) {
      const errStatus = upstreamRes.status;
      if (errStatus === 429) {
        return res.status(429).json({
          error: 'AI scanner is busy right now. Please try again in 30 seconds or type values manually.'
        });
      }
      return res.status(502).json({
        error: 'Vision AI could not process the photo right now. Please try again or enter manually.'
      });
    }

    const geminiData = await upstreamRes.json();
    const rawText = geminiData?.candidates?.[0]?.content?.parts?.[0]?.text || '';

    if (!rawText) {
      return res.status(422).json({
        error: 'Could not read text from this photo. Try a clearer, well-lit shot of the receipt.'
      });
    }

    let parsed;
    try {
      const cleaned = rawText.replace(/```json|```/gi, '').trim();
      parsed = JSON.parse(cleaned);
    } catch {
      return res.status(422).json({
        error: 'Receipt text was unclear. Please snap a sharper photo or enter values manually.'
      });
    }

    const gallons = Number(parsed?.gallons);
    const total = Number(parsed?.total);

    if (!Number.isFinite(gallons) || gallons <= 0 || gallons > 250 || !Number.isFinite(total) || total <= 0 || total > 3000) {
      return res.status(422).json({
        error: 'Could not detect clear Gallons and Total ($) on this receipt. Please retake photo or type manually.'
      });
    }

    const dateStr =
      typeof parsed?.date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(parsed.date.trim())
        ? parsed.date.trim()
        : '';

    const stationStr =
      typeof parsed?.station === 'string' && parsed.station.trim()
        ? parsed.station.trim().slice(0, 40)
        : 'Gas Station';

    return res.status(200).json({
      date: dateStr,
      gallons: Number(gallons.toFixed(3)),
      total: Number(total.toFixed(2)),
      station: stationStr
    });
  } catch (err) {
    return res.status(500).json({
      error: 'Temporary scanner error. Please try again or enter values manually.'
    });
  }
};
