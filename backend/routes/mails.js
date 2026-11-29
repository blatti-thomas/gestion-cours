// ─────────────────────────────────────────────────────────────────────────────
// Module optionnel : relais vers l'API JSON d'un outil de tri de mails externe.
// Désactivé tant que TRI_API_URL et TRI_API_JETON ne sont pas définis.
//
// Le jeton TRI_API_JETON reste côté serveur : le navigateur ne parle qu'à ce
// backend, déjà protégé par la session. Les réponses en flux (NDJSON de la
// discussion avec Qwen) sont transmises au fil de l'eau, sans tampon.
// ─────────────────────────────────────────────────────────────────────────────

const express = require('express');
const { Readable } = require('stream');

const DELAI_MS = 5 * 60 * 1000; // une réponse de Qwen peut prendre plusieurs minutes
const ENTETES_TRANSMIS = ['content-type', 'cache-control', 'x-accel-buffering'];

module.exports = function () {
  const router = express.Router();
  const base = (process.env.TRI_API_URL || '').replace(/\/+$/, '');
  const jeton = process.env.TRI_API_JETON || '';

  router.use(async (req, res) => {
    if (!base || !jeton) {
      return res.status(503).json({ error: 'Module Mails non configuré (TRI_API_URL / TRI_API_JETON)', code: 'mails_non_configure' });
    }
    const cible = base + req.url; // req.url = chemin après /api/mails, requête comprise
    const avecCorps = !['GET', 'HEAD'].includes(req.method);
    const abandon = new AbortController();
    const minuterie = setTimeout(() => abandon.abort(), DELAI_MS);
    // Client parti avant la fin de la réponse : on coupe aussi l'appel à l'outil de tri.
    // (Pas req.on('close') : pour un POST, il se déclenche dès que le corps a été lu.)
    res.on('close', () => { if (!res.writableFinished) abandon.abort(); });

    try {
      const rep = await fetch(cible, {
        method: req.method,
        headers: {
          'X-Tri-Jeton': jeton,
          Accept: req.get('Accept') || 'application/json',
          ...(avecCorps ? { 'Content-Type': 'application/json' } : {}),
        },
        body: avecCorps ? JSON.stringify(req.body ?? {}) : undefined,
        signal: abandon.signal,
      });
      res.status(rep.status);
      for (const nom of ENTETES_TRANSMIS) {
        const v = rep.headers.get(nom);
        if (v) res.setHeader(nom, v);
      }
      if (!rep.body) return res.end();
      Readable.fromWeb(rep.body)
        .on('error', () => res.end())
        .on('end', () => clearTimeout(minuterie))
        .pipe(res);
    } catch (err) {
      clearTimeout(minuterie);
      if (res.headersSent) return res.end();
      const delai = err.name === 'AbortError';
      console.error(`[Mails] ${req.method} ${req.path} : ${delai ? 'délai dépassé' : err.message}`);
      res.status(delai ? 504 : 502).json({ error: delai ? "L'outil de tri n'a pas répondu à temps." : "L'outil de tri est injoignable." });
    }
  });

  return router;
};
