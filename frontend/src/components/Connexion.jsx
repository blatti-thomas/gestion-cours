import React, { useState } from 'react';
import { AlertCircle } from 'lucide-react';
import { seConnecter } from '../utils/api';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Logo } from './app/Navigation';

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
    <div className="min-h-dvh bg-background flex items-center justify-center px-4 pt-safe pb-safe">
      <Card className="w-full max-w-sm">
        <CardHeader>
          <Logo className="mb-2" />
          <CardTitle className="text-xl">Connexion</CardTitle>
          <CardDescription>Cours et mails, un seul mot de passe.</CardDescription>
        </CardHeader>
        <CardContent>
          {nonConfigure ? (
            <p className="flex gap-2 text-sm">
              <AlertCircle aria-hidden="true" className="size-4 mt-0.5 shrink-0 text-warning" />
              <span>Aucun mot de passe n'est encore défini sur le serveur. Lance <code>scripts/mot-de-passe.sh</code> sur le serveur.</span>
            </p>
          ) : (
            <form onSubmit={envoyer} className="flex flex-col gap-4" noValidate>
              {/* Nom d'utilisateur caché : permet au trousseau iOS de mémoriser le mot de passe */}
              <input type="text" name="username" autoComplete="username" value="admin" readOnly hidden />
              <div className="flex flex-col gap-2">
                <Label htmlFor="mot-de-passe">Mot de passe</Label>
                <Input id="mot-de-passe" type="password" name="password" autoComplete="current-password" autoFocus
                  value={motDePasse} onChange={(e) => setMotDePasse(e.target.value)}
                  aria-invalid={erreur ? true : undefined} aria-describedby={erreur ? 'erreur-connexion' : undefined} />
                {erreur && <p id="erreur-connexion" className="text-sm text-destructive">{erreur}</p>}
              </div>
              <Button type="submit" disabled={!motDePasse || envoi} className="w-full">
                {envoi ? 'Connexion…' : 'Se connecter'}
              </Button>
            </form>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
