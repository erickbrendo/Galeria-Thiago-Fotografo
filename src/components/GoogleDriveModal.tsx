import React, { useEffect, useState } from 'react';
import {
  Check,
  ChevronRight,
  Cloud,
  ExternalLink,
  Folder,
  Image as ImageIcon,
  Link2,
  Loader2,
  Search,
  X,
} from 'lucide-react';
import {
  authorizeGoogleDrive,
  downloadDriveImageBlob,
  DriveApiError,
  DriveItem,
  listDriveItems,
} from '../lib/googleDrive';
import {
  parseMultipleDriveOrImageLinks,
  ProcessedImageResult,
  processImageBlob,
} from '../lib/imageUpload';

interface GoogleDriveModalProps {
  isOpen: boolean;
  mode: 'photos' | 'cover';
  onClose: () => void;
  onImport: (items: ProcessedImageResult[]) => Promise<void> | void;
}

type ModalTab = 'drive' | 'links';

interface Crumb {
  id: string | undefined;
  name: string;
}

export const GoogleDriveModal: React.FC<GoogleDriveModalProps> = ({
  isOpen,
  mode,
  onClose,
  onImport,
}) => {
  const [tab, setTab] = useState<ModalTab>('drive');
  const [accessToken, setAccessToken] = useState<string | null>(null);
  const [breadcrumbs, setBreadcrumbs] = useState<Crumb[]>([{ id: undefined, name: 'Meu Drive' }]);
  const [searchText, setSearchText] = useState('');
  const [items, setItems] = useState<DriveItem[]>([]);
  const [selectedMap, setSelectedMap] = useState<Record<string, DriveItem>>({});
  const [loading, setLoading] = useState(false);
  const [importing, setImporting] = useState<{ current: number; total: number } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [apiDisabled, setApiDisabled] = useState(false);

  // Links tab state
  const [linksInput, setLinksInput] = useState('');

  const currentFolderId = breadcrumbs[breadcrumbs.length - 1]?.id;

  const loadDriveFolder = async (
    token: string,
    folderId?: string,
    searchQuery?: string
  ) => {
    setLoading(true);
    setError(null);
    setApiDisabled(false);
    try {
      const files = await listDriveItems(token, { folderId, searchQuery });
      setItems(files);
    } catch (err) {
      if (err instanceof DriveApiError) {
        setError(err.message);
        setApiDisabled(err.apiDisabled);
        if (err.status === 401) {
          setAccessToken(null);
        }
      } else {
        setError('Não foi possível listar os arquivos do Google Drive.');
      }
      setItems([]);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (!isOpen) return;
    setSelectedMap({});
    setError(null);
    if (accessToken && tab === 'drive') {
      loadDriveFolder(accessToken, currentFolderId, searchText);
    }
  }, [isOpen]);

  if (!isOpen) return null;

  const handleConnectDrive = async () => {
    setLoading(true);
    setError(null);
    setApiDisabled(false);
    try {
      const token = await authorizeGoogleDrive();
      setAccessToken(token);
      setBreadcrumbs([{ id: undefined, name: 'Meu Drive' }]);
      await loadDriveFolder(token, undefined, '');
    } catch {
      setError(
        'Não foi possível conectar ao Google Drive. Verifique se o popup não foi bloqueado pelo navegador.'
      );
      setLoading(false);
    }
  };

  const handleOpenFolder = async (folder: DriveItem) => {
    if (!accessToken) return;
    setSearchText('');
    setBreadcrumbs((prev) => [...prev, { id: folder.id, name: folder.name }]);
    await loadDriveFolder(accessToken, folder.id, '');
  };

  const handleBreadcrumbClick = async (idx: number) => {
    if (!accessToken) return;
    const nextCrumbs = breadcrumbs.slice(0, idx + 1);
    setBreadcrumbs(nextCrumbs);
    setSearchText('');
    await loadDriveFolder(accessToken, nextCrumbs[nextCrumbs.length - 1]?.id, '');
  };

  const handleSearchSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!accessToken) return;
    await loadDriveFolder(accessToken, currentFolderId, searchText);
  };

  const folders = items.filter((item) => item.mimeType === 'application/vnd.google-apps.folder');
  const images = items.filter((item) => item.mimeType.startsWith('image/'));
  const selectedList = Object.values(selectedMap);

  const toggleImageSelect = (img: DriveItem) => {
    setSelectedMap((prev) => {
      if (mode === 'cover') {
        return prev[img.id] ? {} : { [img.id]: img };
      }
      const next = { ...prev };
      if (next[img.id]) {
        delete next[img.id];
      } else {
        next[img.id] = img;
      }
      return next;
    });
  };

  const handleSelectAllInFolder = () => {
    if (mode === 'cover') return;
    setSelectedMap((prev) => {
      const next = { ...prev };
      images.forEach((img) => {
        next[img.id] = img;
      });
      return next;
    });
  };

  const handleImportFromDrive = async () => {
    if (!accessToken || selectedList.length === 0) return;
    setImporting({ current: 0, total: selectedList.length });
    setError(null);

    const results: ProcessedImageResult[] = [];
    const failedNames: string[] = [];

    for (let i = 0; i < selectedList.length; i += 1) {
      const item = selectedList[i];
      setImporting({ current: i + 1, total: selectedList.length });
      try {
        const blob = await downloadDriveImageBlob(accessToken, item.id);
        const processed = await processImageBlob(blob, item.name, {
          maxDimension: mode === 'cover' ? 1800 : 1600,
        });
        results.push(processed);
      } catch {
        failedNames.push(item.name);
      }
    }

    setImporting(null);

    if (results.length === 0) {
      setError('Não foi possível baixar as imagens selecionadas do Google Drive.');
      return;
    }

    await onImport(results);
    if (failedNames.length > 0) {
      setError(`${results.length} foto(s) importada(s), mas ${failedNames.length} falharam.`);
    } else {
      onClose();
    }
  };

  const handleImportFromLinks = async (e: React.FormEvent) => {
    e.preventDefault();
    const parsed = parseMultipleDriveOrImageLinks(linksInput);
    if (parsed.length === 0) {
      setError(
        'Cole ao menos um link válido do Google Drive (ex.: https://drive.google.com/file/d/.../view) ou link direto de imagem.'
      );
      return;
    }
    const itemsToImport = mode === 'cover' ? parsed.slice(0, 1) : parsed;
    await onImport(itemsToImport);
    setLinksInput('');
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Importar imagens do Google Drive"
    >
      <div className="bg-white border border-stone-200 w-full max-w-3xl max-h-[88vh] flex flex-col shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-stone-200">
          <div className="flex items-center gap-2.5">
            <Cloud className="w-5 h-5 text-stone-800" />
            <div>
              <h3 className="text-sm font-semibold text-stone-900">
                {mode === 'cover'
                  ? 'Escolher Capa do Google Drive'
                  : 'Importar Fotos do Google Drive'}
              </h3>
              <p className="text-[11px] text-stone-500">
                {mode === 'cover'
                  ? 'Selecione uma imagem do seu Google Drive ou cole o link compartilhado.'
                  : 'Selecione várias imagens de uma vez das suas pastas do Drive ou cole vários links.'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={Boolean(importing)}
            aria-label="Fechar"
            className="p-1.5 text-stone-500 hover:text-stone-900 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Tabs */}
        <div className="flex border-b border-stone-200 px-6 bg-stone-50">
          <button
            type="button"
            onClick={() => {
              setTab('drive');
              setError(null);
            }}
            className={`px-4 py-2.5 text-xs font-medium border-b-2 cursor-pointer inline-flex items-center gap-1.5 ${
              tab === 'drive'
                ? 'border-stone-900 text-stone-950'
                : 'border-transparent text-stone-500 hover:text-stone-900'
            }`}
          >
            <Cloud className="w-3.5 h-3.5" />
            <span>Navegar no meu Google Drive</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setTab('links');
              setError(null);
            }}
            className={`px-4 py-2.5 text-xs font-medium border-b-2 cursor-pointer inline-flex items-center gap-1.5 ${
              tab === 'links'
                ? 'border-stone-900 text-stone-950'
                : 'border-transparent text-stone-500 hover:text-stone-900'
            }`}
          >
            <Link2 className="w-3.5 h-3.5" />
            <span>Colar links do Google Drive</span>
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-6 space-y-4">
          {error && (
            <div className="text-xs text-red-800 bg-red-50 border border-red-200 p-3.5 space-y-2">
              <p>{error}</p>
              {apiDisabled && (
                <div className="flex flex-wrap items-center gap-3 pt-1">
                  <a
                    href="https://console.cloud.google.com/apis/library/drive.googleapis.com?project=galeria-thiago-fotografo"
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 font-medium underline underline-offset-4 text-red-900"
                  >
                    <span>Ativar Google Drive API no Google Cloud</span>
                    <ExternalLink className="w-3 h-3" />
                  </a>
                  <button
                    type="button"
                    onClick={() => {
                      setTab('links');
                      setError(null);
                    }}
                    className="font-medium underline underline-offset-4 text-stone-900 cursor-pointer"
                  >
                    Ou colar links do Drive agora
                  </button>
                </div>
              )}
            </div>
          )}

          {tab === 'drive' ? (
            !accessToken ? (
              <div className="py-10 text-center space-y-4">
                <div className="w-12 h-12 mx-auto rounded-full bg-stone-100 flex items-center justify-center text-stone-700">
                  <Cloud className="w-6 h-6" />
                </div>
                <div className="space-y-1 max-w-md mx-auto">
                  <p className="text-sm font-medium text-stone-900">
                    Conecte seu Google Drive para escolher fotos diretamente
                  </p>
                  <p className="text-xs text-stone-500 leading-relaxed">
                    Autorize acesso somente leitura ao seu Google Drive para navegar pelas pastas
                    dos ensaios e importar várias imagens de uma só vez.
                  </p>
                </div>
                <div className="flex flex-wrap items-center justify-center gap-3 pt-1">
                  <button
                    type="button"
                    onClick={handleConnectDrive}
                    disabled={loading}
                    className="inline-flex items-center gap-2 px-5 py-2.5 text-xs font-medium bg-stone-900 text-white hover:bg-stone-800 disabled:opacity-50 cursor-pointer"
                  >
                    {loading ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : (
                      <Cloud className="w-4 h-4" />
                    )}
                    <span>{loading ? 'Conectando...' : 'Conectar Google Drive'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setTab('links')}
                    className="px-4 py-2.5 text-xs border border-stone-300 text-stone-700 hover:border-stone-900 cursor-pointer"
                  >
                    Prefiro colar links do Drive
                  </button>
                </div>
              </div>
            ) : (
              <div className="space-y-4">
                {/* Search + Breadcrumbs */}
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <nav className="flex flex-wrap items-center gap-1 text-xs text-stone-600">
                    {breadcrumbs.map((crumb, idx) => (
                      <React.Fragment key={crumb.id ?? 'root'}>
                        {idx > 0 && <ChevronRight className="w-3.5 h-3.5 text-stone-400" />}
                        <button
                          type="button"
                          onClick={() => handleBreadcrumbClick(idx)}
                          className={`hover:text-stone-950 cursor-pointer ${
                            idx === breadcrumbs.length - 1
                              ? 'font-semibold text-stone-950'
                              : 'underline underline-offset-2'
                          }`}
                        >
                          {crumb.name}
                        </button>
                      </React.Fragment>
                    ))}
                  </nav>

                  <form onSubmit={handleSearchSubmit} className="flex items-center gap-1.5">
                    <div className="relative">
                      <Search className="w-3.5 h-3.5 text-stone-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                      <input
                        type="text"
                        value={searchText}
                        onChange={(e) => setSearchText(e.target.value)}
                        placeholder="Buscar pasta ou foto..."
                        className="pl-8 pr-3 py-1.5 text-xs border border-stone-300 w-48"
                      />
                    </div>
                    <button
                      type="submit"
                      className="px-3 py-1.5 text-xs bg-stone-900 text-white hover:bg-stone-800 cursor-pointer"
                    >
                      Buscar
                    </button>
                  </form>
                </div>

                {loading ? (
                  <div className="py-12 flex flex-col items-center gap-2 text-xs text-stone-500">
                    <Loader2 className="w-5 h-5 animate-spin" />
                    <span>Carregando arquivos do Google Drive...</span>
                  </div>
                ) : (
                  <div className="space-y-5">
                    {/* Folders */}
                    {folders.length > 0 && (
                      <div className="space-y-2">
                        <p className="text-[11px] uppercase tracking-wider text-stone-500 font-medium">
                          Pastas ({folders.length})
                        </p>
                        <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                          {folders.map((folder) => (
                            <button
                              key={folder.id}
                              type="button"
                              onClick={() => handleOpenFolder(folder)}
                              className="flex items-center gap-2 px-3 py-2 text-left text-xs border border-stone-200 hover:border-stone-900 bg-stone-50 cursor-pointer truncate"
                            >
                              <Folder className="w-4 h-4 text-stone-600 shrink-0" />
                              <span className="truncate text-stone-800">{folder.name}</span>
                            </button>
                          ))}
                        </div>
                      </div>
                    )}

                    {/* Images */}
                    {images.length > 0 ? (
                      <div className="space-y-2">
                        <div className="flex items-center justify-between">
                          <p className="text-[11px] uppercase tracking-wider text-stone-500 font-medium">
                            Imagens ({images.length})
                          </p>
                          {mode === 'photos' && (
                            <div className="flex items-center gap-3 text-xs">
                              <button
                                type="button"
                                onClick={handleSelectAllInFolder}
                                className="underline underline-offset-2 text-stone-700 hover:text-stone-950 cursor-pointer"
                              >
                                Selecionar todas ({images.length})
                              </button>
                              {selectedList.length > 0 && (
                                <button
                                  type="button"
                                  onClick={() => setSelectedMap({})}
                                  className="underline underline-offset-2 text-stone-500 hover:text-stone-900 cursor-pointer"
                                >
                                  Limpar seleção
                                </button>
                              )}
                            </div>
                          )}
                        </div>

                        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                          {images.map((img) => {
                            const isSelected = Boolean(selectedMap[img.id]);
                            return (
                              <button
                                key={img.id}
                                type="button"
                                onClick={() => toggleImageSelect(img)}
                                className={`group relative border text-left overflow-hidden cursor-pointer transition-all ${
                                  isSelected
                                    ? 'border-stone-950 ring-2 ring-stone-900'
                                    : 'border-stone-200 hover:border-stone-500'
                                }`}
                              >
                                <div className="aspect-square bg-stone-100 flex items-center justify-center overflow-hidden">
                                  {img.thumbnailLink ? (
                                    <img
                                      src={img.thumbnailLink}
                                      alt={img.name}
                                      referrerPolicy="no-referrer"
                                      className="w-full h-full object-cover"
                                    />
                                  ) : (
                                    <ImageIcon className="w-6 h-6 text-stone-400" />
                                  )}
                                </div>
                                <div
                                  className={`absolute top-2 right-2 w-5 h-5 flex items-center justify-center border text-[10px] ${
                                    isSelected
                                      ? 'bg-stone-950 border-stone-950 text-white'
                                      : 'bg-white/90 border-stone-400 text-transparent'
                                  }`}
                                >
                                  <Check className="w-3.5 h-3.5" />
                                </div>
                                <p className="px-2 py-1.5 text-[11px] text-stone-700 truncate bg-white">
                                  {img.name}
                                </p>
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    ) : (
                      folders.length === 0 && (
                        <p className="text-xs text-stone-500 text-center py-8">
                          Nenhuma pasta ou imagem encontrada aqui.
                        </p>
                      )
                    )}
                  </div>
                )}
              </div>
            )
          ) : (
            <form id="drive-links-form" onSubmit={handleImportFromLinks} className="space-y-3">
              <label className="block text-xs font-medium text-stone-800">
                Cole um ou vários links do Google Drive (um por linha)
              </label>
              <textarea
                rows={7}
                value={linksInput}
                onChange={(e) => setLinksInput(e.target.value)}
                placeholder={
                  'https://drive.google.com/file/d/1AbCdEfGhIjKlMnOpQrStUv/view?usp=sharing\nhttps://drive.google.com/file/d/2WxYzAbCdEfGhIjKlMnOpQr/view?usp=sharing'
                }
                className="w-full px-3 py-2 text-xs font-mono border border-stone-300 resize-y"
              />
              <p className="text-[11px] text-stone-500 leading-relaxed">
                Dica: no Google Drive, compartilhe os arquivos ou a pasta como{' '}
                <strong className="text-stone-700">“Qualquer pessoa com o link (Leitor)”</strong> e
                cole os links aqui. Eles serão convertidos automaticamente em imagens em alta
                qualidade.
              </p>
            </form>
          )}
        </div>

        {/* Footer */}
        <div className="px-6 py-4 border-t border-stone-200 bg-stone-50 flex items-center justify-between gap-3">
          {importing ? (
            <div className="flex items-center gap-2 text-xs text-stone-700">
              <Loader2 className="w-4 h-4 animate-spin" />
              <span>
                Baixando e otimizando foto {importing.current} de {importing.total}...
              </span>
            </div>
          ) : (
            <p className="text-xs text-stone-500">
              {tab === 'drive'
                ? `${selectedList.length} imagem(ns) selecionada(s)`
                : `${parseMultipleDriveOrImageLinks(linksInput).length} link(s) reconhecido(s)`}
            </p>
          )}

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              disabled={Boolean(importing)}
              className="px-4 py-2 text-xs border border-stone-300 text-stone-700 hover:border-stone-900 cursor-pointer"
            >
              Cancelar
            </button>
            {tab === 'drive' ? (
              <button
                type="button"
                disabled={selectedList.length === 0 || Boolean(importing)}
                onClick={handleImportFromDrive}
                className="px-5 py-2 text-xs font-medium bg-stone-900 text-white hover:bg-stone-800 disabled:opacity-40 cursor-pointer"
              >
                {importing
                  ? 'Importando...'
                  : mode === 'cover'
                    ? 'Usar como capa'
                    : `Importar ${selectedList.length} foto(s)`}
              </button>
            ) : (
              <button
                type="submit"
                form="drive-links-form"
                className="px-5 py-2 text-xs font-medium bg-stone-900 text-white hover:bg-stone-800 cursor-pointer"
              >
                {mode === 'cover' ? 'Usar link como capa' : 'Importar links'}
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
