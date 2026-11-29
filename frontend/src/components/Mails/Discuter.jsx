import React, { useEffect, useRef, useState } from 'react';
import { effacerDiscussion, envoyerQuestion, getDiscussion } from '../../utils/api';
import { Button, Tag } from '../../ui';
import { EnTete, Messages, erreurDe, useMessages } from './commun';

// Discuter : Qwen cherche dans l'archive msgvault et répond en citant les mails.
// Même flux NDJSON que la page de l'outil (étapes, sources, texte, erreur, fin), lu au fil de l'eau.

const EXEMPLES = [
  "Qu'est-ce qui est urgent cette semaine ?",
  'Quels mails de la HEIG ai-je reçus ces 7 derniers jours ?',
  'Est-ce qu’un client Layerly attend une réponse ?',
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
            ? <a key={j} href={lienSur(s.lien)} target="_blank" rel="noopener noreferrer" title={s.objet} className="underline underline-offset-4">[{ref[1]}]</a>
            : morceau;
        }
        return morceau;
      });
    return <React.Fragment key={i}>{puce ? <>– {contenu}</> : contenu}{i < lignes.length - 1 && <br />}</React.Fragment>;
  });
}

function Sources({ sources, recherche }) {
  if (!sources?.length) return null;
  const n = sources.length;
  return (
    <details className="text-ax-caption text-ax-fog">
      <summary className="cursor-pointer min-h-ax-touch flex items-center">
        {recherche ? <>{n} mail{n > 1 ? 's' : ''} lu{n > 1 ? 's' : ''} · recherche <span className="text-ax-paper">&nbsp;{recherche}</span></>
          : <>{n} mail{n > 1 ? 's' : ''} du tri récent</>}
      </summary>
      <ol className="flex flex-col gap-ax-half pl-ax-2">
        {sources.map((s, i) => (
          <li key={i}>
            <span className="text-ax-steel">{i + 1}. </span>
            {lienSur(s.lien)
              ? <a href={lienSur(s.lien)} target="_blank" rel="noopener noreferrer" className="text-ax-paper underline underline-offset-4">{s.objet}</a>
              : <span className="text-ax-paper">{s.objet}</span>}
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
    <div className="max-w-ax-layout mx-auto px-ax-gutter py-ax-4 flex flex-col gap-ax-3">
      <EnTete titre="Discuter" sousTitre="Qwen cherche dans l'archive de tes 7 comptes et répond en citant les mails. Tout reste sur ton serveur."
        droite={<Button onClick={nouvelle} disabled={enCours || fil.length === 0}>Nouvelle discussion</Button>} />
      <Messages messages={msg.messages} onFermer={msg.fermer} />

      <div className="flex flex-col gap-ax-2" aria-live="polite">
        {fil.map((m, i) => (m.role === 'user' ? (
          <p key={i} className="self-end max-w-prose bg-ax-graphite rounded-ax-sm px-ax-2 py-ax-1 text-ax-body whitespace-pre-wrap">{m.contenu}</p>
        ) : (
          <div key={i} className="flex flex-col gap-ax-1 border-l-ax-bar border-l-ax-iron pl-ax-2">
            <div className="flex items-baseline gap-ax-2">
              <Tag>Qwen</Tag>
              {m.etape && <span className="text-ax-caption text-ax-steel">{m.etape.toLowerCase()}</span>}
            </div>
            {m.contenu && <p className="text-ax-body"><Texte texte={m.contenu} sources={m.sources || []} /></p>}
            {m.erreur && <p className="text-ax-body"><span aria-hidden="true" className="text-ax-alerte">[!] </span>{m.erreur}</p>}
            <Sources sources={m.sources} recherche={m.recherche} />
          </div>
        )))}
        <div ref={bas} />
      </div>

      {fil.length === 0 && (
        <section className="flex flex-col gap-ax-1">
          <h2 className="text-ax-caption uppercase text-ax-steel">Pour commencer</h2>
          <div className="flex flex-wrap gap-ax-1">
            {EXEMPLES.map((q) => <Button key={q} taille="compact" fleche={false} onClick={() => envoyer(q)}>{q}</Button>)}
          </div>
        </section>
      )}

      <form className="sticky ax-colle-bas bg-ax-void py-ax-1 flex items-end gap-ax-1 border-t border-ax-iron"
        onSubmit={(e) => { e.preventDefault(); envoyer(); }}>
        <label htmlFor="question" className="ax-sr-only">Question sur tes mails</label>
        <textarea id="question" ref={zone} rows={1} value={question} placeholder="Pose ta question sur tes mails"
          onChange={(e) => { setQuestion(e.target.value); e.target.style.height = ''; e.target.style.height = `${Math.min(e.target.scrollHeight, 160)}px`; }}
          onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); envoyer(); } }}
          className="flex-1 resize-none bg-ax-carbon border border-ax-slate rounded-ax-sm px-ax-2 py-ax-1 min-h-ax-touch text-ax-input text-ax-paper placeholder:text-ax-steel focus:border-ax-chalk focus:outline-none" />
        <Button variante="primaire" type="submit" disabled={enCours || !question.trim()}>{enCours ? 'Qwen répond…' : 'Envoyer'}</Button>
      </form>
    </div>
  );
}
