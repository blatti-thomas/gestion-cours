// Hachage du mot de passe (scrypt), sans autre dépendance que crypto :
// utilisable seul, par exemple depuis outils/hacher-mot-de-passe.js dans un conteneur node nu.
// Format : scrypt:N:r:p:sel:hash (base64url, sans « $ » pour ne pas gêner docker compose).
const crypto = require('crypto');

const b64 = (buf) => Buffer.from(buf).toString('base64url');

function hacher(motDePasse) {
  const N = 16384, r = 8, p = 1;
  const sel = crypto.randomBytes(16);
  const hash = crypto.scryptSync(String(motDePasse), sel, 32, { N, r, p });
  return ['scrypt', N, r, p, b64(sel), b64(hash)].join(':');
}

function verifier(motDePasse, stocke) {
  const parts = String(stocke || '').split(':');
  if (parts.length !== 6 || parts[0] !== 'scrypt') return false;
  const [, N, r, p, sel, attendu] = parts;
  const attenduBuf = Buffer.from(attendu, 'base64url');
  if (attenduBuf.length === 0) return false;
  let calcule;
  try {
    calcule = crypto.scryptSync(String(motDePasse), Buffer.from(sel, 'base64url'), attenduBuf.length,
      { N: Number(N), r: Number(r), p: Number(p), maxmem: 64 * 1024 * 1024 });
  } catch {
    return false;
  }
  return crypto.timingSafeEqual(calcule, attenduBuf);
}

module.exports = { hacher, verifier };
