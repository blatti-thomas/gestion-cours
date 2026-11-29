import React, { useEffect, useState, useCallback } from 'react';
import ReactMarkdown from 'react-markdown';
import { NotebookPen, Pencil, Pin, PinOff, Plus, Search, Trash2 } from 'lucide-react';
import { getNotes, createNote, updateNote, deleteNote } from '../../utils/api';
import useStore from '../../store/useStore';
import Modal from '../Modal';
import Page, { MenuSecondaire, Section, Vide } from '../app/Page';
import { Segment } from '../app/Champs';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Skeleton } from '@/components/ui/skeleton';
import { Textarea } from '@/components/ui/textarea';

// Les notes n'ont pas de couleur affichée : le champ « color » reste en base et est
// renvoyé tel quel à l'enregistrement (aucune donnée perdue).

// ─── Carte aperçu ─────────────────────────────────────────────────────────────
function NoteCard({ note, onView, onEdit, onDelete, onTogglePin }) {
  return (
    <article className="group relative flex flex-col rounded-xl border bg-card shadow-xs hover:border-foreground/20 transition-colors">
      <div className="flex items-start gap-1 pl-4 pr-1 pt-2">
        <button type="button" onClick={() => onView(note)}
          className="flex-1 min-w-0 text-left py-1.5 font-medium truncate after:absolute after:inset-0 after:rounded-xl">
          {note.pinned ? <Pin aria-label="Épinglée" className="inline size-3.5 mr-1.5 align-[-2px] text-primary" /> : null}
          {note.title}
        </button>
        <div className="relative z-10">
          <MenuSecondaire discret libelle={`Actions pour « ${note.title} »`} items={[
            { libelle: note.pinned ? 'Désépingler' : 'Épingler', icone: note.pinned ? PinOff : Pin, onClick: () => onTogglePin(note) },
            { libelle: 'Modifier', icone: Pencil, onClick: () => onEdit(note) },
            { separateur: true },
            { libelle: 'Supprimer', icone: Trash2, destructif: true, onClick: () => onDelete(note.id) },
          ]} />
        </div>
      </div>
      <div className="markdown px-4 pb-4 line-clamp-6 overflow-hidden text-muted-foreground" aria-hidden="true">
        <ReactMarkdown>{note.content || '*Vide*'}</ReactMarkdown>
      </div>
    </article>
  );
}

// ─── Visionneuse ──────────────────────────────────────────────────────────────
function NoteViewer({ note, onEdit, onDelete, onTogglePin }) {
  return (
    <div className="flex flex-col gap-4">
      {note.content
        ? <div className="markdown"><ReactMarkdown>{note.content}</ReactMarkdown></div>
        : <p className="text-sm text-muted-foreground">Cette note est vide.</p>}
      <div className="flex items-center gap-2 border-t pt-3">
        <Button variant="ghost" size="icon" onClick={() => onTogglePin(note)} aria-label={note.pinned ? 'Désépingler' : 'Épingler'}
          className={note.pinned ? 'text-primary' : 'text-muted-foreground'}>
          {note.pinned ? <PinOff /> : <Pin />}
        </Button>
        <Button variant="ghost" size="icon" onClick={() => onDelete(note.id)} aria-label="Supprimer la note"
          className="text-muted-foreground hover:text-destructive">
          <Trash2 />
        </Button>
        <Button onClick={onEdit} className="ml-auto"><Pencil />Modifier</Button>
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
  const [mode, setMode] = useState('editer');
  const set = (k, v) => setForm(f => ({ ...f, [k]: v }));
  const valide = form.title.trim();

  return (
    <form className="flex flex-col gap-4" onSubmit={(e) => { e.preventDefault(); if (valide) onSave(form); }}>
      <Input aria-label="Titre de la note" placeholder="Titre" value={form.title}
        onChange={e => set('title', e.target.value)} autoFocus={!note} className="text-base font-medium" />
      <div className="flex items-center gap-3">
        <Segment libelle="Mode" valeur={mode} onChange={setMode}
          options={[{ valeur: 'editer', libelle: 'Éditer' }, { valeur: 'apercu', libelle: 'Aperçu' }]} />
        <span className="text-xs text-muted-foreground ml-auto">Markdown accepté</span>
      </div>
      {mode === 'apercu' ? (
        <div className="markdown min-h-64 rounded-lg border p-3">
          <ReactMarkdown>{form.content || '*Rien à afficher*'}</ReactMarkdown>
        </div>
      ) : (
        <Textarea aria-label="Contenu" rows={12} className="min-h-64 font-mono text-sm"
          value={form.content} onChange={e => set('content', e.target.value)}
          placeholder="Écris ta note ici…" />
      )}
      <div className="flex flex-col-reverse sm:flex-row sm:items-center gap-3">
        <div className="flex items-center gap-3 sm:mr-auto">
          <Checkbox id="note-epingle" checked={!!form.pinned} onCheckedChange={v => set('pinned', v === true)} />
          <Label htmlFor="note-epingle" className="font-normal">Épingler</Label>
        </div>
        <div className="flex flex-col-reverse sm:flex-row gap-2">
          <Button type="button" variant="outline" onClick={onCancel}>Annuler</Button>
          <Button type="submit" disabled={!valide}>Enregistrer</Button>
        </div>
      </div>
    </form>
  );
}

// ─── Page principale ──────────────────────────────────────────────────────────
export default function Notes() {
  const { addToast } = useStore();
  const [notes, setNotes]           = useState([]);
  const [loading, setLoading]       = useState(true);
  const [viewing, setViewing]       = useState(null);   // note ouverte en lecture
  const [editing, setEditing]       = useState(null);
  const [showEditor, setShowEditor] = useState(false);
  const [search, setSearch]         = useState('');

  const fetchNotes = useCallback(() => {
    getNotes().then(r => setNotes(r.data)).finally(() => setLoading(false));
  }, []);

  useEffect(() => { fetchNotes(); }, [fetchNotes]);

  const ouvrirEditeur = (note = null) => { setViewing(null); setEditing(note); setShowEditor(true); };
  const fermerEditeur = () => { setShowEditor(false); setEditing(null); };

  const handleSave = async (form) => {
    try {
      if (editing?.id) {
        await updateNote(editing.id, form);
        addToast('Note mise à jour');
      } else {
        await createNote(form);
        addToast('Note créée');
      }
      fermerEditeur();
      fetchNotes();
    } catch { addToast("Impossible d'enregistrer la note", 'error'); }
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
    if (viewing?.id === note.id) setViewing(v => ({ ...v, pinned: !v.pinned }));
    fetchNotes();
  };

  const q = search.trim().toLowerCase();
  const filtered = notes.filter(n => !q || n.title.toLowerCase().includes(q) || (n.content || '').toLowerCase().includes(q));
  const pinned = filtered.filter(n => n.pinned);
  const rest   = filtered.filter(n => !n.pinned);
  const grille = 'grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3';
  const carte = (n) => (
    <NoteCard key={n.id} note={n} onView={setViewing} onEdit={ouvrirEditeur}
      onDelete={handleDelete} onTogglePin={handleTogglePin} />
  );

  return (
    <Page titre="Pense-bêtes" large
      action={{ libelle: 'Nouvelle note', icone: Plus, onClick: () => ouvrirEditeur() }}
      outils={notes.length > 0 && (
        <div className="relative sm:max-w-sm">
          <Search aria-hidden="true" className="absolute left-3 top-1/2 -translate-y-1/2 size-4 text-muted-foreground" />
          <Input type="search" aria-label="Rechercher une note" placeholder="Rechercher…" className="pl-9"
            value={search} onChange={e => setSearch(e.target.value)} />
        </div>
      )}>

      {loading ? (
        <div className={grille}>{[0, 1, 2].map(i => <Skeleton key={i} className="h-36 rounded-xl" />)}</div>
      ) : filtered.length === 0 ? (
        <Vide icone={NotebookPen} titre={notes.length ? 'Aucune note trouvée' : 'Aucune note'}>
          {notes.length ? 'Essaie un autre mot.' : 'Garde ici formules, liens et rappels.'}
        </Vide>
      ) : (
        <div className="flex flex-col gap-8">
          {pinned.length > 0 && (
            <Section titre="Épinglées"><div className={grille}>{pinned.map(carte)}</div></Section>
          )}
          {rest.length > 0 && (
            <Section titre={pinned.length > 0 ? 'Autres notes' : undefined}><div className={grille}>{rest.map(carte)}</div></Section>
          )}
        </div>
      )}

      <Modal open={!!viewing} onClose={() => setViewing(null)} size="lg" title={viewing?.title || ''}>
        {viewing && (
          <NoteViewer note={viewing} onEdit={() => ouvrirEditeur(viewing)}
            onDelete={handleDelete} onTogglePin={handleTogglePin} />
        )}
      </Modal>

      <Modal open={showEditor} onClose={fermerEditeur} size="lg" title={editing ? 'Modifier la note' : 'Nouvelle note'}>
        <NoteEditor key={editing?.id || 'nouvelle'} note={editing} onSave={handleSave} onCancel={fermerEditeur} />
      </Modal>
    </Page>
  );
}
