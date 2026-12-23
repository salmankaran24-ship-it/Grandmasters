import express from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import dotenv from 'dotenv';
import { GoogleGenAI } from '@google/genai';
import { createServer as createViteServer } from 'vite';
import { registerSocialRoutes } from './serverSocial.ts';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;

const app = express();
app.use(express.json({ limit: '1mb' }));
registerSocialRoutes(app);

// Shared server-side Gemini client per @google/genai Interactions API spec
function getGeminiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') return null;
  return new GoogleGenAI({
    apiKey,
    httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
  });
}

// Strict allowlisted match URL parsers for Lichess & Chess.com
const LICHESS_GAME_RE = /^https?:\/\/(?:www\.)?lichess\.org\/([A-Za-z0-9]{8})(?:[A-Za-z0-9]{4})?(?:[/?#].*)?$/i;
const CHESSCOM_GAME_RE = /^https?:\/\/(?:www\.)?chess\.com\/game\/(live|daily)\/(\d+)(?:[/?#].*)?$/i;

app.post('/api/commentary', async (req, res) => {
  try {
    const {
      pgn,
      tone = 'Coach',
      openingEco,
      openingName,
      whiteAccuracy,
      blackAccuracy,
      whiteAcpl,
      blackAcpl,
      keyMoments,
    } = req.body ?? {};

    if (typeof pgn !== 'string' || !pgn.trim()) {
      return res.status(400).json({ error: 'PGN text is required for commentary generation.' });
    }

    const ai = getGeminiClient();
    if (!ai) {
      return res.status(503).json({
        error: 'Gemini API key is not configured on this server. Add GEMINI_API_KEY in Settings > Secrets, or use the offline commentary report.',
      });
    }

    const allowedTones = ['Coach', 'Grandmaster Analyst', 'Play-by-Play Commentator'];
    const safeTone = allowedTones.includes(tone) ? tone : 'Coach';

    const compactMoments = Array.isArray(keyMoments)
      ? keyMoments.slice(0, 8).map((m: Record<string, unknown>) => ({
          move: `${String(m.moveNumber ?? '')}${m.color === 'b' ? '...' : '.'} ${String(m.san ?? '')}`,
          label: String(m.classification ?? ''),
          cpLoss: Number(m.cpLoss ?? 0),
          evalAfter: String(m.evalAfter ?? ''),
          better: String(m.bestAlternativeSan ?? ''),
        }))
      : [];

    const prompt = [
      `Analyze the following chess game in the voice of a ${safeTone}.`,
      `Opening detected: ${String(openingEco ?? 'A00')} ${String(openingName ?? 'Unknown')}.`,
      `Metrics: White accuracy ${Number(whiteAccuracy ?? 0)}% (ACPL ${Number(whiteAcpl ?? 0)}), Black accuracy ${Number(blackAccuracy ?? 0)}% (ACPL ${Number(blackAcpl ?? 0)}).`,
      `Key engine moments: ${JSON.stringify(compactMoments)}.`,
      `PGN:\n${pgn.slice(0, 6000)}`,
      `Provide concise, crisp, instructive prose without markdown formatting inside JSON string values.`,
    ].join('\n\n');

    const interaction = await ai.interactions.create({
      model: 'gemini-helium',
      system_instruction:
        'You are an expert chess commentator and coach. Return strictly valid JSON matching the provided schema. Keep executiveSummary to 2-3 punchy sentences and actionItems to exactly 3 concrete study recommendations tied to the game.',
      input: prompt,
      store: false,
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: {
          type: 'object',
          properties: {
            openingEco: { type: 'string' },
            openingName: { type: 'string' },
            strategicTheme: { type: 'string' },
            executiveSummary: { type: 'string' },
            turningPointNote: { type: 'string' },
            actionItems: {
              type: 'array',
              items: { type: 'string' },
              minItems: 3,
              maxItems: 3,
            },
          },
          required: [
            'openingEco',
            'openingName',
            'strategicTheme',
            'executiveSummary',
            'turningPointNote',
            'actionItems',
          ],
        },
      },
    });

    const raw = interaction.output_text?.trim();
    if (!raw) {
      return res.status(502).json({ error: 'Gemini returned an empty commentary response.' });
    }

    const parsed = JSON.parse(raw) as {
      openingEco: string;
      openingName: string;
      strategicTheme: string;
      executiveSummary: string;
      turningPointNote: string;
      actionItems: string[];
    };

    return res.json({
      source: 'gemini',
      tone: safeTone,
      openingEco: parsed.openingEco,
      openingName: parsed.openingName,
      strategicTheme: parsed.strategicTheme,
      executiveSummary: parsed.executiveSummary,
      turningPointNote: parsed.turningPointNote,
      actionItems: [
        parsed.actionItems[0] ?? 'Review the critical turning point move.',
        parsed.actionItems[1] ?? 'Solve daily tactics aligned with your opening.',
        parsed.actionItems[2] ?? 'Check MultiPV candidate moves before finalizing captures.',
      ],
    });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Unexpected commentary generation failure.';
    return res.status(502).json({ error: `Commentary request failed: ${message}` });
  }
});

app.post('/api/fetch-game', async (req, res) => {
  try {
    const rawUrl = typeof req.body?.url === 'string' ? req.body.url.trim() : '';
    if (!rawUrl) {
      return res.status(400).json({ error: 'Please paste a valid Lichess or Chess.com game URL.' });
    }

    let parsedUrl: URL;
    try {
      parsedUrl = new URL(rawUrl);
    } catch {
      return res.status(400).json({ error: 'Malformed URL. Paste a full https://lichess.org/... or https://www.chess.com/game/... link.' });
    }

    if (parsedUrl.protocol !== 'https:' && parsedUrl.protocol !== 'http:') {
      return res.status(400).json({ error: 'Only HTTP/HTTPS Lichess and Chess.com URLs are supported.' });
    }

    const lichessMatch = rawUrl.match(LICHESS_GAME_RE);
    if (lichessMatch) {
      const gameId = lichessMatch[1];
      const exportUrl = `https://lichess.org/game/export/${encodeURIComponent(gameId)}?clocks=1&evals=0`;
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 8000);
      try {
        const upstream = await fetch(exportUrl, {
          headers: { Accept: 'application/x-chess-pgn', 'User-Agent': 'GrandmasterStudio/1.0' },
          signal: controller.signal,
        });
        if (upstream.status === 404) {
          return res.status(404).json({ error: 'Lichess game not found or marked private.' });
        }
        if (upstream.status === 429) {
          return res.status(429).json({ error: 'Lichess rate limit reached. Try again shortly or paste raw PGN.' });
        }
        if (!upstream.ok) {
          return res.status(502).json({ error: `Lichess returned HTTP ${upstream.status}.` });
        }
        const pgn = await upstream.text();
        if (!pgn.trim()) {
          return res.status(502).json({ error: 'Lichess returned an empty PGN.' });
        }
        return res.json({ platform: 'lichess', gameId, pgn });
      } finally {
        clearTimeout(timer);
      }
    }

    const chessComMatch = rawUrl.match(CHESSCOM_GAME_RE);
    if (chessComMatch) {
      const gameType = chessComMatch[1].toLowerCase();
      const gameId = chessComMatch[2];
      const callbackUrl = `https://www.chess.com/callback/${encodeURIComponent(gameType)}/game/${encodeURIComponent(gameId)}`;
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 8000);
      try {
        const upstream = await fetch(callbackUrl, {
          headers: { Accept: 'application/json', 'User-Agent': 'GrandmasterStudio/1.0' },
          signal: controller.signal,
        });
        if (upstream.status === 404) {
          return res.status(404).json({ error: 'Chess.com game not found or still private.' });
        }
        if (upstream.status === 429) {
          return res.status(429).json({ error: 'Chess.com rate limit reached. Please paste raw PGN.' });
        }
        if (!upstream.ok) {
          return res.status(502).json({ error: `Chess.com callback returned HTTP ${upstream.status}. Paste raw PGN as a fallback.` });
        }
        const payload = (await upstream.json()) as { game?: { pgnHeaders?: Record<string, string>; moveList?: string } };
        if (!payload?.game) {
          return res.status(422).json({ error: 'Game appears ongoing or lacks public PGN data. Paste raw PGN instead.' });
        }
        return res.json({
          platform: 'chess.com',
          gameId,
          headers: payload.game.pgnHeaders ?? {},
          warning: 'Chess.com callback uses compressed moveList encoding; paste the exported PGN for full annotation.',
          pgn: '',
        });
      } finally {
        clearTimeout(timer);
      }
    }

    return res.status(400).json({
      error: 'Unsupported URL. Expected https://lichess.org/{id} or https://www.chess.com/game/live/{id}.',
    });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Network error.';
    return res.status(502).json({ error: `Unable to fetch match: ${message}. You can paste raw PGN/FEN offline.` });
  }
});

async function start() {
  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Grandmaster Studio listening on http://localhost:${PORT}`);
  });
}

start().catch((err) => {
  console.error('Server failed to start:', err);
  process.exit(1);
});
