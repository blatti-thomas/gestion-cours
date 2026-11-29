// Lit un mot de passe sur l'entrée standard et affiche son hash scrypt
// (format attendu par GESTION_MOT_DE_PASSE_HASH). Utilisé par mot-de-passe.sh :
// le mot de passe n'apparaît ni à l'écran, ni dans l'historique, ni dans les journaux.
const { hacher } = require('../motdepasse');

let entree = '';
process.stdin.setEncoding('utf8');
process.stdin.on('data', (d) => { entree += d; });
process.stdin.on('end', () => {
  const motDePasse = entree.replace(/\r?\n$/, '');
  if (motDePasse.length < 10) {
    console.error('Mot de passe trop court (10 caractères minimum).');
    process.exit(1);
  }
  process.stdout.write(hacher(motDePasse) + '\n');
});
