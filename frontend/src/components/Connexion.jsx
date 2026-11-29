import React, { useState } from 'react';
import { seConnecter } from '../utils/api';
import { Button, Logo, Saisie } from '../ui';

// Écran de connexion unique (cours + mails). Intégré au SPA, sans redirection :
// la PWA installée sur iPhone reste en mode « application » pendant la connexion.
export default function Connexion({ onConnecte, nonConfigure = false }) {
  const [motDePasse, setMotDePasse] = useState('');
  const [erreur, setErreur] = useState('');
  const [envoi, setEnvoi] = useState(false);

  const envoyer = async (e) => {
    e.preventDefault();
    if (!motDePasse || envoi) return;
    setEnvoi(true);
    setErreur('');
    try {
      await seConnecter(motDePasse);
      setMotDePasse('');
      onConnecte();
    } catch (err) {
      setErreur(err.response?.data?.error || 'Serveur injoignable.');
    } finally {
      setEnvoi(false);
    }
  };

  return (
    <div className="ax-root flex items-center justify-center px-ax-gutter ax-safe-top ax-safe-bottom">
      <main className="w-full max-w-sm flex flex-col gap-ax-4">
        <header className="flex flex-col gap-ax-1">
          <Logo className="h-ax-5 w-auto self-start" />
          <h1 className="text-ax-heading-lg">Connexion</h1>
          <p className="text-ax-body text-ax-fog">Cours et mails, un seul mot de passe.</p>
        </header>

        {nonConfigure ? (
          <p className="text-ax-body text-ax-paper">
            <span aria-hidden="true" className="text-ax-alerte">[!] </span>Aucun mot de passe n'est encore défini sur le serveur.
            Lance <span className="text-ax-fog">scripts/mot-de-passe.sh</span> sur le serveur.
          </p>
        ) : (
          <form onSubmit={envoyer} className="flex flex-col gap-ax-3" noValidate>
            {/* Nom d'utilisateur caché : permet au trousseau iOS de mémoriser le mot de passe */}
            <input type="text" name="username" autoComplete="username" value="admin" readOnly hidden />
            <Saisie
              libelle="Mot de passe"
              type="password"
              name="password"
              autoComplete="current-password"
              autoFocus
              value={motDePasse}
              onChange={(e) => setMotDePasse(e.target.value)}
              erreur={erreur}
            />
            <Button variante="primaire" type="submit" disabled={!motDePasse || envoi} className="self-start">
              {envoi ? 'Connexion…' : 'Se connecter'}
            </Button>
          </form>
        )}
      </main>
    </div>
  );
}
