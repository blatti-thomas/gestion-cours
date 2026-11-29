import React, { useEffect, useState, useCallback, useRef } from 'react';
import { getFiles, uploadFile, deleteFile, getFileViewUrl } from '../../utils/api';
import useStore from '../../store/useStore';
import SubjectOptions from '../SubjectOptions';
import { format, parseISO } from 'date-fns';
import { fr } from 'date-fns/locale';

function formatSize(bytes) {
  if (!bytes) return '—';
  if (bytes < 1024) return `${bytes} o`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} Ko`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} Mo`;
}

function FileIcon({ mime }) {
  if (mime?.includes('pdf')) return null;
  if (mime?.includes('image')) return null;
  return null;
}

function PDFViewer({ url, title, onClose }) {
  return (
    <div className="fixed inset-0 z-50 flex flex-col bg-surface-900">
      <div className="flex items-center justify-between px-4 py-3 bg-surface-800 border-b border-slate-700 flex-shrink-0">
        <span className="font-medium text-slate-200 truncate max-w-xl">{title}</span>
        <div className="flex items-center gap-2">
          <a href={url} download className="btn-ghost text-xs">
             Télécharger
          </a>
          <button onClick={onClose} className="btn-ghost text-xs">
             Fermer
          </button>
        </div>
      </div>
      <iframe
        src={url}
        className="flex-1 w-full border-0"
        title={title}
      />
    </div>
  );
}

export default function Files() {
  const { addToast } = useStore();
  const [files, setFiles] = useState([]);
  const [loading, setLoading] = useState(true);
  const [uploading, setUploading] = useState(false);
  const [filterSubject, setFilterSubject] = useState('');
  const [viewerFile, setViewerFile] = useState(null);
  const [dragOver, setDragOver] = useState(false);
  const fileInputRef = useRef(null);
  const uploadSubjectRef = useRef('');

  const fetchFiles = useCallback(() => {
    const params = {};
    if (filterSubject) params.subject = filterSubject;
    getFiles(params).then(r => setFiles(r.data)).finally(() => setLoading(false));
  }, [filterSubject]);

  useEffect(() => { fetchFiles(); }, [fetchFiles]);

  const doUpload = async (file, subject = '') => {
    setUploading(true);
    const fd = new FormData();
    fd.append('file', file);
    fd.append('subject', subject);
    try {
      await uploadFile(fd);
      addToast(`"${file.name}" importé`);
      fetchFiles();
    } catch { addToast('Erreur lors de l\'upload', 'error'); }
    finally { setUploading(false); }
  };

  const handleFileInput = (e) => {
    const file = e.target.files[0];
    if (!file) return;
    doUpload(file, uploadSubjectRef.current);
    e.target.value = '';
  };

  const handleDrop = (e) => {
    e.preventDefault();
    setDragOver(false);
    const file = e.dataTransfer.files[0];
    if (file) doUpload(file);
  };

  const handleDelete = async (id, name) => {
    if (!confirm(`Supprimer "${name}" ?`)) return;
    await deleteFile(id);
    addToast('Fichier supprimé');
    fetchFiles();
  };

  const openViewer = (file) => {
    setViewerFile({ url: getFileViewUrl(file.id), title: file.original_name, mime: file.mime_type });
  };

  return (
    <div className="p-6 max-w-5xl mx-auto space-y-5">
      {/* Viewer fullscreen */}
      {viewerFile && (
        <PDFViewer url={viewerFile.url} title={viewerFile.title} onClose={() => setViewerFile(null)} />
      )}

      {/* Header */}
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold text-slate-100">Fichiers & Documents</h1>
        <div className="flex items-center gap-2">
          <select className="input py-1.5 text-xs w-auto"
            onChange={e => { uploadSubjectRef.current = e.target.value; }}>
            <option value="">— Matière (upload) —</option>
            <SubjectOptions />
          </select>
          <label className={`btn-primary cursor-pointer ${uploading ? 'opacity-60' : ''}`}>
            
            {uploading ? 'Upload...' : 'Importer'}
            <input ref={fileInputRef} type="file" className="hidden"
              accept=".pdf,.doc,.docx,.ppt,.pptx,.xls,.xlsx,.jpg,.jpeg,.png,.txt,.md"
              onChange={handleFileInput} disabled={uploading} />
          </label>
        </div>
      </div>

      {/* Filter */}
      <div className="flex items-center gap-3">
        
        <select className="input py-1.5 text-xs w-auto"
          value={filterSubject} onChange={e => setFilterSubject(e.target.value)}>
          <option value="">Toutes les matières</option>
          <SubjectOptions />
        </select>
      </div>

      {/* Drop Zone */}
      <div
        onDragOver={e => { e.preventDefault(); setDragOver(true); }}
        onDragLeave={() => setDragOver(false)}
        onDrop={handleDrop}
        onClick={() => fileInputRef.current?.click()}
        className={`border-2 border-dashed rounded-xl p-8 text-center cursor-pointer transition-all
          ${dragOver
            ? 'border-ax-ember bg-ax-ember/10 text-ax-ember-texte'
            : 'border-slate-600 text-slate-500 hover:border-slate-500 hover:text-slate-400'
          }`}
      >
        
        <p className="text-sm font-medium">Glisse-dépose un fichier ou clique pour l'importer</p>
        <p className="text-xs mt-1">PDF, Word, PowerPoint, images — 50 Mo max</p>
      </div>

      {/* Files grid */}
      {loading ? (
        <div className="flex justify-center py-12">
          <div className="w-8 h-8 border-2 border-ax-ember border-t-transparent rounded-full animate-spin" />
        </div>
      ) : files.length === 0 ? (
        <div className="card flex flex-col items-center py-12 text-slate-500 gap-2">
          
          <p>Aucun fichier importé</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {files.map(file => (
            <div key={file.id} className="card group hover:border-slate-600 transition-colors">
              <div className="flex items-start gap-3">
                
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-medium text-slate-200 truncate" title={file.original_name}>
                    {file.original_name}
                  </p>
                  <div className="flex items-center gap-2 mt-0.5 flex-wrap">
                    {file.subject && (
                      <span className="badge bg-ax-ember/20 text-ax-ember-texte border border-ax-ember/30">
                        {file.subject}
                      </span>
                    )}
                    <span className="text-xs text-slate-500">{formatSize(file.size)}</span>
                  </div>
                  <p className="text-xs text-slate-600 mt-1">
                    {format(parseISO(file.created_at), "d MMM yyyy", { locale: fr })}
                  </p>
                </div>
              </div>

              {/* Actions */}
              <div className="flex gap-2 mt-3 pt-3 border-t border-slate-700/50 opacity-0 group-hover:opacity-100 transition-opacity">
                <button onClick={() => openViewer(file)} className="btn-ghost flex-1 justify-center text-xs">
                   Voir
                </button>
                <a href={getFileViewUrl(file.id)} download={file.original_name}
                  className="btn-ghost flex-1 justify-center text-xs">
                   DL
                </a>
                <button onClick={() => handleDelete(file.id, file.original_name)}
                  className="p-2 rounded-lg text-slate-400 hover:text-red-400 hover:bg-red-500/10 transition-colors">
                  
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
