import React, { useState } from 'react';
import { Menu, X } from 'lucide-react';
import { MenuSectionId } from '../types';

interface FixedHeaderProps {
  activeSection: MenuSectionId | 'album' | 'home' | 'studio';
  hasOpenAlbum: boolean;
  onSelectSection: (section: MenuSectionId) => void;
  onReturnToAlbumOrHome: () => void;
  onOpenStudio: () => void;
  photographerName: string;
}

const MENU_ITEMS: { id: MenuSectionId; label: string }[] = [
  { id: 'sobre', label: 'Sobre o Fotógrafo' },
  { id: 'contato', label: 'Contato' },
  { id: 'portfolio', label: 'Portfólio' },
  { id: 'dicas', label: 'Dicas' },
  { id: 'avaliacoes', label: 'Avaliações' },
];

export const FixedHeader: React.FC<FixedHeaderProps> = ({
  activeSection,
  hasOpenAlbum,
  onSelectSection,
  onReturnToAlbumOrHome,
  onOpenStudio,
  photographerName,
}) => {
  const [mobileOpen, setMobileOpen] = useState(false);

  const handleNavClick = (id: MenuSectionId) => {
    setMobileOpen(false);
    onSelectSection(id);
  };

  return (
    <header className="sticky top-0 z-40 w-full bg-white/95 backdrop-blur-sm border-b border-stone-200">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-8">
        {/* Zone 1: Single-element brand wordmark */}
        <button
          type="button"
          onClick={() => {
            setMobileOpen(false);
            onReturnToAlbumOrHome();
          }}
          className="font-cursive-great text-3xl text-stone-900 hover:opacity-75 transition-opacity whitespace-nowrap shrink-0 cursor-pointer leading-none pt-1"
        >
          {photographerName}
        </button>

        {/* Zone 2: Exact 5 fixed navigation items */}
        <nav
          aria-label="Menu principal"
          className="hidden lg:flex items-center gap-7 text-sm text-stone-600"
        >
          {MENU_ITEMS.map((item) => {
            const isActive = activeSection === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleNavClick(item.id)}
                className={`py-1 transition-colors whitespace-nowrap shrink-0 cursor-pointer border-b ${
                  isActive
                    ? 'text-stone-950 border-stone-900 font-medium'
                    : 'border-transparent hover:text-stone-900 hover:border-stone-300'
                }`}
              >
                {item.label}
              </button>
            );
          })}
        </nav>

        {/* Zone 3: Single primary action */}
        <div className="flex items-center gap-3 shrink-0">
          {hasOpenAlbum && activeSection !== 'album' ? (
            <button
              type="button"
              onClick={() => {
                setMobileOpen(false);
                onReturnToAlbumOrHome();
              }}
              className="px-4 py-2 text-xs font-medium tracking-wide bg-stone-900 text-white hover:bg-stone-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Voltar ao Álbum
            </button>
          ) : (
            <button
              type="button"
              onClick={() => {
                setMobileOpen(false);
                onOpenStudio();
              }}
              className={`px-4 py-2 text-xs font-medium tracking-wide transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                activeSection === 'studio'
                  ? 'bg-stone-900 text-white'
                  : 'border border-stone-300 text-stone-800 hover:border-stone-900 hover:text-stone-950'
              }`}
            >
              Área do Fotógrafo
            </button>
          )}

          {/* Mobile menu toggle */}
          <button
            type="button"
            onClick={() => setMobileOpen((prev) => !prev)}
            aria-label={mobileOpen ? 'Fechar menu' : 'Abrir menu'}
            className="lg:hidden p-2 text-stone-700 hover:text-stone-950 cursor-pointer"
          >
            {mobileOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>
        </div>
      </div>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="lg:hidden border-t border-stone-200 bg-white px-4 py-4 space-y-1">
          {MENU_ITEMS.map((item) => {
            const isActive = activeSection === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleNavClick(item.id)}
                className={`block w-full text-left px-3 py-2.5 text-sm transition-colors cursor-pointer ${
                  isActive
                    ? 'text-stone-950 font-medium bg-stone-100'
                    : 'text-stone-600 hover:text-stone-950 hover:bg-stone-50'
                }`}
              >
                {item.label}
              </button>
            );
          })}
          {hasOpenAlbum && activeSection !== 'album' && (
            <button
              type="button"
              onClick={() => {
                setMobileOpen(false);
                onOpenStudio();
              }}
              className="block w-full text-left px-3 py-2.5 text-sm text-stone-600 hover:text-stone-950 border-t border-stone-100 mt-2 pt-3 cursor-pointer"
            >
              Área do Fotógrafo
            </button>
          )}
        </div>
      )}
    </header>
  );
};
