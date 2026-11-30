import React, { useEffect, useRef, useState } from 'react';
import { AlertTriangle, ArrowUp, Bot, Loader2, MessageSquarePlus } from 'lucide-react';
import { effacerDiscussion, envoyerQuestion, getDiscussion } from '../../utils/api';
import Page from '../app/Page';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { Messages, erreurDe, useMessages } from './commun';

// Discuter : Qwen cherche dans l'archive msgvault et répond en citant les mails.
// Même flux NDJSON que la page de l'outil (étapes, sources, texte, erreur, fin), lu au fil de l'eau.
// L'action unique de la page est la zone de saisie, collée en bas.

const EXEMPLES = [
  "Qu'est-ce qui est urgent cette semaine ?",
  'Quels mails de mon école ai-je reçus ces 7 derniers jours ?',
  'Est-ce que quelqu’un attend une réponse de ma part ?',
  "Résume mes mails d'aujourd'hui",
];

const lienSur = (u) => (/^https:\/\/mail\.google\.com\//.test(u || '') ? u : '');

// Mise en forme minimale et sûre (éléments React, jamais de HTML injecté) :
// **gras**, puces, retours à la ligne, renvois [n] vers les sources.
function Texte({ texte, sources }) {
  const lignes = texte.split('\n');
  return lignes.map((ligne, i) => {
    const puce = /^\s*[-*•] /.test(ligne);
    const contenu = (puce ? ligne.replace(/^\s*[-*•] /, '') : ligne)
      .split(/(\*\*[^*\n]+\*\*|\[\d+\])/g)
      .map((morceau, j) => {
        if (/^\*\*[^*]+\*\*$/.test(morceau)) return <strong key={j}>{morceau.slice(2, -2)}</strong>;
        const ref = morceau.match(/^\[(\d+)\]$/);
        if (ref) {
          const s = sources[Number(ref[1]) - 1];
          return s && lienSur(s.lien)
            ? <a key={j} href={lienSur(s.lien)} target="_blank" rel="noopener noreferrer" title={s.objet} className="text-primary underline underline-offset-4">[{ref[1]}]</a>
            : morceau;
        }
        return morceau;
      });
    return <React.Fragment key={i}>{puce ? <>- {contenu}</> : contenu}{i < lignes.length - 1 && <br />}</React.Fragment>;
  });
}

function Sources({ sources, recherche }) {
  if (!sources?.length) return null;
  const n = sources.length;
  return (
    <details className="text-xs text-muted-foreground group">
      <summary className="cursor-pointer min-h-9 flex items-center hover:text-foreground">
        {recherche ? <>{n} mail{n > 1 ? 's' : ''} lu{n > 1 ? 's' : ''} · recherche « {recherche} »</>
          : <>{n} mail{n > 1 ? 's' : ''} du tri récent</>}
      </summary>
      <ol className="flex flex-col gap-1.5 pl-1 pb-1">
        {sources.map((s, i) => (
          <li key={i} className="break-words">
            <span className="tabular-nums">{i + 1}. </span>
            {lienSur(s.lien)
              ? <a href={lienSur(s.lien)} target="_blank" rel="noopener noreferrer" className="text-foreground underline underline-offset-4">{s.objet}</a>
              : <span className="text-foreground">{s.objet}</span>}
            <span> · {s.expediteur} · {s.date}</span>
          </li>
        ))}
      </ol>
    </details>
  );
}

export default function Discuter() {
  const [fil, setFil] = useState([]);
  const [question, setQuestion] = useState('');
  const [enCours, setEnCours] = useState(false);
  const bas = useRef(null);
  const zone = useRef(null);
  const msg = useMessages();

  useEffect(() => {
    getDiscussion().then((r) => setFil(r.data.messages)).catch((err) => msg.erreur(erreurDe(err)));
  }, []);
  useEffect(() => { bas.current?.scrollIntoView({ block: 'end' }); }, [fil]);

  const envoyer = async (q) => {
    const texteQ = (q ?? question).trim();
    if (!texteQ || enCours) return;
    setQuestion('');
    if (zone.current) zone.current.style.height = '';
    setEnCours(true);
    const maj = (patch) => setFil((f) => [...f.slice(0, -1), { ...f[f.length - 1], ...patch }]);
    setFil((f) => [...f, { role: 'user', contenu: texteQ }, { role: 'assistant', contenu: '', etape: 'connexion…', sources: [] }]);
    let texte = '';
    try {
      await envoyerQuestion(texteQ, (ev) => {
        if (ev.type === 'etape') maj({ etape: ev.texte });
        else if (ev.type === 'sources') maj({ sources: ev.sources, recherche: ev.recherche });
        else if (ev.type === 'texte') { texte += ev.texte; maj({ contenu: texte, etape: '' }); }
        else if (ev.type === 'erreur') maj({ erreur: ev.texte, etape: '' });
      });
    } catch (err) {
      maj({ erreur: `Connexion interrompue : ${err.message || err}` });
    }
    maj({ etape: '' });
    setEnCours(false);
    zone.current?.focus();
  };

  const nouvelle = async () => {
    if (!window.confirm('Effacer toute la discussion ?')) return;
    try { await effacerDiscussion(); setFil([]); } catch (err) { msg.erreur(erreurDe(err)); }
  };

  return (
    <Page titre="Discuter" sousTitre="L'IA cherche dans l'archive de tes comptes et répond en citant les mails. Tout reste sur ton serveur."
      className="pb-0 md:pb-0"
      menu={fil.length > 0 ? [{ libelle: 'Nouvelle discussion', icone: MessageSquarePlus, onClick: nouvelle, disabled: enCours }] : []}>
      <Messages messages={msg.messages} onFermer={msg.fermer} />

      <div className="flex flex-col gap-5 min-h-[30dvh]" aria-live="polite">
        {fil.map((m, i) => (m.role === 'user' ? (
          <p key={i} className="self-end max-w-[85%] md:max-w-prose rounded-2xl rounded-br-md bg-primary text-primary-foreground px-4 py-2 whitespace-pre-wrap break-words">
            {m.contenu}
          </p>
        ) : (
          <div key={i} className="flex gap-3 max-w-prose">
            <span aria-hidden="true" className="size-8 rounded-full bg-muted flex items-center justify-center shrink-0">
              <Bot className="size-4 text-muted-foreground" />
            </span>
            <div className="flex-1 min-w-0 flex flex-col gap-2 pt-1">
              <span className="sr-only">IA :</span>
              {m.etape && (
                <span className="inline-flex items-center gap-2 text-xs text-muted-foreground">
                  <Loader2 aria-hidden="true" className="size-3.5 animate-spin" />{m.etape.toLowerCase()}
                </span>
              )}
              {m.contenu && <p className="leading-relaxed break-words"><Texte texte={m.contenu} sources={m.sources || []} /></p>}
              {m.erreur && (
                <p className="text-sm text-destructive flex items-start gap-1.5">
                  <AlertTriangle aria-hidden="true" className="size-4 shrink-0 mt-0.5" />{m.erreur}
                </p>
              )}
              <Sources sources={m.sources} recherche={m.recherche} />
            </div>
          </div>
        )))}

        {fil.length === 0 && (
          <section className="flex flex-col gap-3">
            <h2 className="text-sm font-medium text-muted-foreground">Pour commencer</h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {EXEMPLES.map((q) => (
                <button key={q} type="button" onClick={() => envoyer(q)}
                  className="text-left text-sm rounded-xl border bg-card px-4 py-3 hover:border-foreground/30 hover:bg-accent/50 transition-colors">
                  {q}
                </button>
              ))}
            </div>
          </section>
        )}
        <div ref={bas} />
      </div>

      {/* Zone de saisie collée en bas, au-dessus de la barre d'onglets sur téléphone */}
      <form className="sticky z-20 bottom-[calc(var(--nav-bottom-height)+env(safe-area-inset-bottom,0px))] md:bottom-0 -mx-4 md:mx-0 mt-6 px-4 md:px-0 py-3 bg-background/95 backdrop-blur"
        onSubmit={(e) => { e.preventDefault(); envoyer(); }}>
        <div className="flex items-end gap-2 rounded-2xl border bg-card p-2 shadow-sm focus-within:border-ring focus-within:ring-[3px] focus-within:ring-ring/30">
          <label htmlFor="question" className="sr-only">Question sur tes mails</label>
          <Textarea id="question" ref={zone} rows={1} value={question} placeholder="Pose ta question sur tes mails"
            onChange={(e) => { setQuestion(e.target.value); e.target.style.height = ''; e.target.style.height = `${Math.min(e.target.scrollHeight, 160)}px`; }}
            onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); envoyer(); } }}
            className="flex-1 min-h-10 resize-none border-0 bg-transparent dark:bg-transparent shadow-none focus-visible:ring-0 px-2 py-2" />
          <Button type="submit" size="icon" className="size-10 rounded-xl shrink-0" disabled={enCours || !question.trim()}
            aria-label={enCours ? 'L’IA répond' : 'Envoyer'}>
            {enCours ? <Loader2 className="animate-spin" /> : <ArrowUp />}
          </Button>
        </div>
      </form>
    </Page>
  );
}
