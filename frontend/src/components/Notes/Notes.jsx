import React, { useEffect, useState, useCallback } from 'react';
import ReactMarkdown from 'react-markdown';
import { getNotes, createNote, updateNote, deleteNote } from '../../utils/api';
import useStore from '../../store/useStore';
import { Tag } from '../../ui';

// Axiom : les notes n'ont plus de couleur de fond. Le champ « color » reste en base et est
// renvoyé tel quel à l'enregistrement (aucune donnée perdue), il n'est simplement plus affiché.

const ACTION = 'min-h-ax-touch text-ax-caption uppercase text-ax-fog underline underline-offset-4 hover:text-ax-paper transition-colors duration-ax-fast';

// ─── Carte aperçu ─────────────────────────────────────────────────────────────
function NoteCard({ note, onView, onEdit, onDelete, onTogglePin }) {
  return (
    <article className="bg-ax-graphite border border-ax-iron rounded-ax-sm p-ax-2 flex flex-col gap-ax-1 hover:border-ax-slate transition-colors duration-ax-fast">
      <div className="flex items-start justify-between gap-ax-2">
        <button type="button" onClick={() => onView(note)} className="text-left text-ax-body font-bold text-ax-paper flex-1 min-w-0 truncate hover:underline underline-offset-4">
          {note.title}
        </button>
        {note.pinned ? <Tag>Épinglée</Tag> : null}
      </div>

      {/* Aperçu tronqué */}
      <button type="button" onClick={() => onView(note)} className="text-left ax-markdown line-clamp-6 overflow-hidden" tabIndex={-1} aria-hidden="true">
        <ReactMarkdown>{note.content || '*Vide*'}</ReactMarkdown>
      </button>

      <div className="flex items-center gap-x-ax-2 flex-wrap mt-auto pt-ax-1 border-t border-ax-iron">
        <button type="button" onClick={() => onView(note)} className={ACTION}>Ouvrir</button>
        <button type="button" onClick={() => onTogglePin(note)} className={ACTION}>{note.pinned ? 'Désépingler' : 'Épingler'}</button>
        <button type="button" onClick={() => onEdit(note)} className={ACTION}>Modifier</button>
        <button type="button" onClick={() => onDelete(note.id)} className={ACTION}>Supprimer</button>
      </div>
    </article>
  );
}

// ─── Visionneuse lecture seule ────────────────────────────────────────────────
function NoteViewer({ note, onClose, onEdit, onDelete, onTogglePin }) {
  // Fermer avec Échap
  useEffect(() => {
    const handleKey = (e) => { if (e.key === 'Escape') onClose(); };
    document.addEventListener('keydown', handleKey);
    return () => document.removeEventListener('keydown', handleKey);
  }, [onClose]);

  return (
    <div className="fixed inset-0 z-50 flex items-end md:items-center justify-center md:p-ax-2 font-ax-mono">
      <div className="absolute inset-0 bg-ax-void/80" onClick={onClose} aria-hidden="true" />
      <div role="dialog" aria-modal="true" aria-labelledby="note-titre"
        className="relative bg-ax-carbon border border-ax-iron rounded-ax-sm w-full md:max-w-2xl flex flex-col max-h-[92dvh] ax-safe-bottom">
        <div className="flex items-start gap-ax-2 pl-ax-2 border-b border-ax-iron flex-shrink-0">
          <div className="flex-1 min-w-0 py-ax-1 flex flex-col gap-ax-half">
            {note.pinned ? <Tag>Épinglée</Tag> : null}
            <h2 id="note-titre" className="text-ax-heading-sm break-words">{note.title}</h2>
          </div>
          <button type="button" onClick={onClose} aria-label="Fermer"
            className="min-w-ax-touch min-h-ax-touch text-ax-heading text-ax-alerte hover:text-ax-paper">×</button>
        </div>

        {/* Contenu Markdown complet */}
        <div className="flex-1 overflow-y-auto p-ax-2">
          {note.content ? (
            <div className="ax-markdown"><ReactMarkdown>{note.content}</ReactMarkdown></div>
          ) : (
            <p className="text-ax-body text-ax-steel">Cette note est vide.</p>
          )}
        </div>

        <div className="flex items-center justify-between gap-ax-2 flex-wrap px-ax-2 py-ax-1 border-t border-ax-iron flex-shrink-0">
          <div className="flex gap-x-ax-2">
            <button type="button" onClick={() => onTogglePin(note)} className={ACTION}>{note.pinned ? 'Désépingler' : 'Épingler'}</button>
            <button type="button" onClick={() => onDelete(note.id)} className={ACTION}>Supprimer</button>
          </div>
          <div className="flex gap-ax-1">
            <button type="button" onClick={onClose} className="btn-ghost">Fermer</button>
            <button type="button" onClick={onEdit} className="btn-primary">Modifier la note</button>
          </div>
        </div>
      </div>
    </div>
  );
}

// ─── Éditeur ──────────────────────────────────────────────────────────────────
function NoteEditor({ note, onSave, onCancel }) {
  const [form, setForm] = useState({
    title:   note?.title   || '',
    content: note?.content || '',
    color:   note?.color   || '#1e293b',   // conservé tel quel (non affiché)
    pinned:  note?.pinned  || false,
  });
  const [preview, setPreview] = useState(false);
  const set = (k, v) => setForm(f => ({ ...f, [k]: v }));

  return (
    <div className="fixed inset-0 z-50 flex items-end md:items-center justify-center md:p-ax-2 font-ax-mono">
      <div className="absolute inset-0 bg-ax-void/80" onClick={onCancel} aria-hidden="true" />
      <div role="dialog" aria-modal="true" aria-label={note ? 'Modifier la note' : 'Nouvelle note'}
        className="relative bg-ax-carbon border border-ax-iron rounded-ax-sm w-full md:max-w-2xl flex flex-col max-h-[92dvh] ax-safe-bottom">

        <div className="flex items-center gap-ax-1 pl-ax-2 border-b border-ax-iron">
          <label htmlFor="note-titre-saisie" className="ax-sr-only">Titre de la note</label>
          <input id="note-titre-saisie" className="input flex-1 my-ax-1" placeholder="Titre de la note"
            value={form.title} onChange={e => set('title', e.target.value)} autoFocus />
          <button type="button" onClick={onCancel} aria-label="Fermer"
            className="min-w-ax-touch min-h-ax-touch text-ax-heading text-ax-alerte hover:text-ax-paper">×</button>
        </div>

        {/* Onglets Éditer / Aperçu */}
        <div className="flex items-center gap-ax-3 px-ax-2 border-b border-ax-iron">
          {[[false, 'Éditer'], [true, 'Aperçu']].map(([val, lib]) => (
            <button type="button" key={lib} onClick={() => setPreview(val)} aria-current={preview === val ? 'true' : undefined}
              className={`min-h-ax-touch text-ax-caption uppercase border-b transition-colors duration-ax-fast
                ${preview === val ? 'border-ax-paper text-ax-paper' : 'border-transparent text-ax-fog hover:text-ax-paper'}`}>
              {lib}
            </button>
          ))}
          <span className="text-ax-caption text-ax-steel ml-auto">Markdown accepté</span>
        </div>

        <div className="flex-1 overflow-y-auto p-ax-2">
          {preview ? (
            <div className="ax-markdown min-h-[var(--space-12)]">
              <ReactMarkdown>{form.content || '*Rien à afficher*'}</ReactMarkdown>
            </div>
          ) : (
            <>
              <label htmlFor="note-contenu" className="ax-sr-only">Contenu</label>
              <textarea id="note-contenu"
                className="w-full bg-transparent text-ax-input text-ax-paper resize-none focus:outline-none placeholder:text-ax-steel"
                value={form.content}
                onChange={e => set('content', e.target.value)}
                placeholder="Écris ta note ici… (Markdown accepté)"
                rows={16}
              />
            </>
          )}
        </div>

        <div className="flex items-center justify-between gap-ax-2 px-ax-2 py-ax-1 border-t border-ax-iron">
          <label className="flex items-center gap-ax-1 min-h-ax-touch cursor-pointer">
            <input type="checkbox" checked={form.pinned} onChange={e => set('pinned', e.target.checked)}
              className="w-ax-2 h-ax-2 accent-ax-paper" />
            <span className="text-ax-body">Épingler</span>
          </label>
          <div className="flex gap-ax-1">
            <button type="button" onClick={onCancel} className="btn-ghost">Annuler</button>
            <button type="button" onClick={() => onSave(form)} className="btn-primary">Enregistrer</button>
          </div>
        </div>
      </div>
    </div>
  );
}

// ─── Page principale ──────────────────────────────────────────────────────────
export default function Notes() {
  const { addToast } = useStore();
  const [notes, setNotes]           = useState([]);
  const [viewing, setViewing]       = useState(null);   // note ouverte en lecture
  const [editing, setEditing]       = useState(null);
  const [showEditor, setShowEditor] = useState(false);
  const [search, setSearch]         = useState('');

  const fetchNotes = useCallback(() => {
    getNotes().then(r => setNotes(r.data));
  }, []);

  useEffect(() => { fetchNotes(); }, [fetchNotes]);

  const handleSave = async (form) => {
    try {
      if (editing?.id) {
        await updateNote(editing.id, form);
        addToast('Note mise à jour');
      } else {
        await createNote(form);
        addToast('Note créée');
      }
      setShowEditor(false);
      setEditing(null);
      fetchNotes();
    } catch { addToast('Erreur', 'error'); }
  };

  const handleDelete = async (id) => {
    if (!confirm('Supprimer cette note ?')) return;
    await deleteNote(id);
    addToast('Note supprimée');
    setViewing(null);
    fetchNotes();
  };

  const handleTogglePin = async (note) => {
    await updateNote(note.id, { ...note, pinned: !note.pinned });
    // Mettre à jour le viewer si ouvert
    if (viewing?.id === note.id) setViewing(v => ({ ...v, pinned: !v.pinned }));
    fetchNotes();
  };

  // Ouvrir l'éditeur depuis le viewer
  const openEditorFromViewer = () => {
    setEditing(viewing);
    setViewing(null);
    setShowEditor(true);
  };

  const filtered = notes.filter(n =>
    n.title.toLowerCase().includes(search.toLowerCase()) ||
    n.content.toLowerCase().includes(search.toLowerCase())
  );

  const pinned = filtered.filter(n => n.pinned);
  const rest   = filtered.filter(n => !n.pinned);
  const carte = (n) => (
    <NoteCard key={n.id} note={n}
      onView={setViewing}
      onEdit={note => { setEditing(note); setShowEditor(true); }}
      onDelete={handleDelete}
      onTogglePin={handleTogglePin} />
  );

  return (
    <div className="max-w-ax-layout mx-auto px-ax-gutter py-ax-4 flex flex-col gap-ax-3">
      <div className="flex items-end justify-between gap-ax-2">
        <div className="flex flex-col gap-ax-half">
          <Tag>Cours</Tag>
          <h1 className="text-ax-heading-lg">Pense-bêtes</h1>
        </div>
        <button type="button" onClick={() => { setEditing(null); setShowEditor(true); }} className="btn-primary">Nouvelle note</button>
      </div>

      <div className="max-w-sm">
        <label htmlFor="recherche-note" className="ax-sr-only">Rechercher une note</label>
        <input id="recherche-note" className="input" placeholder="Rechercher une note…"
          value={search} onChange={e => setSearch(e.target.value)} />
      </div>

      {pinned.length > 0 && (
        <section className="flex flex-col gap-ax-1" aria-labelledby="notes-epinglees">
          <h2 id="notes-epinglees" className="text-ax-caption uppercase text-ax-steel">Épinglées</h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-ax-2">{pinned.map(carte)}</div>
        </section>
      )}

      {rest.length > 0 && (
        <section className="flex flex-col gap-ax-1" aria-label="Autres notes">
          {pinned.length > 0 && <h2 className="text-ax-caption uppercase text-ax-steel">Autres notes</h2>}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-ax-2">{rest.map(carte)}</div>
        </section>
      )}

      {filtered.length === 0 && (
        <div className="flex flex-col items-start gap-ax-2 py-ax-4">
          <p className="text-ax-body text-ax-steel">Aucune note trouvée.</p>
          <button type="button" onClick={() => { setEditing(null); setShowEditor(true); }} className="btn-secondaire">Créer une note</button>
        </div>
      )}

      {viewing && (
        <NoteViewer
          note={viewing}
          onClose={() => setViewing(null)}
          onEdit={openEditorFromViewer}
          onDelete={handleDelete}
          onTogglePin={handleTogglePin}
        />
      )}

      {showEditor && (
        <NoteEditor
          note={editing}
          onSave={handleSave}
          onCancel={() => { setShowEditor(false); setEditing(null); }}
        />
      )}
    </div>
  );
}
