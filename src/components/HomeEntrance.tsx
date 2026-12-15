import React, { useState } from 'react';
import { ArrowRight, Download, KeyRound, Lock } from 'lucide-react';
import { DEMO_DELIVERY_ALBUM, DEMO_PROOFING_ALBUM, GALLERY_ASSETS } from '../data/defaults';
import { MenuSectionId } from '../types';

interface HomeEntranceProps {
  onOpenAlbumSlug: (slug: string) => void;
  onSelectSection: (section: MenuSectionId) => void;
  notFoundSlug?: string | null;
}

export const HomeEntrance: React.FC<HomeEntranceProps> = ({
  onOpenAlbumSlug,
  onSelectSection,
  notFoundSlug,
}) => {
  const [slugInput, setSlugInput] = useState('');

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = slugInput
      .trim()
      .replace(/^.*album=/i, '')
      .replace(/[^a-zA-Z0-9_-]/g, '');
    if (cleaned) {
      onOpenAlbumSlug(cleaned);
    }
  };

  return (
    <div className="min-h-[calc(100vh-64px)] bg-white text-stone-900">
      {/* Split Hero: Editorial Presentation + Featured Cover */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-12 pb-16 lg:pt-20 lg:pb-24">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-12 items-stretch">
          <div className="lg:col-span-6 flex flex-col justify-center space-y-7">
            <p className="text-xs tracking-[0.24em] uppercase text-stone-500">
              Álbuns Fotográficos Privados
            </p>
            <h1 className="font-cursive-great text-6xl sm:text-7xl text-stone-900 font-normal leading-[1.08]">
              Galeria Thiago Carvalho
            </h1>
            <p className="text-sm sm:text-base text-stone-600 leading-relaxed max-w-lg">
              Um espaço reservado e atemporal para você reviver seu ensaio, escolher suas
              fotografias favoritas com calma e receber a entrega final em alta resolução.
            </p>

            {/* Private Link / Code Access Form */}
            <form onSubmit={handleSubmit} className="max-w-md space-y-2.5 pt-2">
              <label
                htmlFor="private-album-code"
                className="flex items-center gap-2 text-xs font-medium text-stone-700"
              >
                <KeyRound className="w-3.5 h-3.5" />
                <span>Recebeu um link ou código privado do seu álbum?</span>
              </label>
              <div className="flex items-stretch gap-2">
                <input
                  id="private-album-code"
                  type="text"
                  value={slugInput}
                  onChange={(e) => setSlugInput(e.target.value)}
                  placeholder="Cole o link ou código do álbum..."
                  className="flex-1 px-3.5 py-2.5 text-sm border border-stone-300 focus:outline-none focus:border-stone-900"
                />
                <button
                  type="submit"
                  className="px-5 py-2.5 text-xs font-medium bg-stone-900 text-white hover:bg-stone-800 transition-colors cursor-pointer whitespace-nowrap shrink-0"
                >
                  Abrir álbum
                </button>
              </div>
              {notFoundSlug && (
                <p className="text-xs text-red-700">
                  Álbum privado “{notFoundSlug}” não encontrado. Verifique o link enviado pelo
                  fotógrafo.
                </p>
              )}
            </form>
          </div>

          <div className="lg:col-span-6">
            <div className="w-full h-full min-h-[340px] lg:min-h-[440px] overflow-hidden bg-stone-100">
              <img
                src={GALLERY_ASSETS.coupleCover}
                alt="Ensaio fotográfico autoral por Thiago Carvalho"
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover"
              />
            </div>
          </div>
        </div>
      </section>

      {/* Hairline divider */}
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="h-px bg-stone-200" />
      </div>

      {/* Interactive Showcase of the Two Core Private Album Pages */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-16 lg:py-20 space-y-10">
        <div className="max-w-2xl space-y-2">
          <p className="text-xs tracking-[0.22em] uppercase text-stone-500">
            Experiência do Cliente
          </p>
          <h2 className="font-serif-cormorant text-3xl sm:text-4xl text-stone-900 font-normal">
            Conheça as duas páginas da galeria privada
          </h2>
          <p className="text-sm text-stone-600 leading-relaxed">
            Todo álbum é acessível somente pelo link exclusivo enviado ao cliente e inicia com uma
            abertura em tela cheia de 5 segundos, capa horizontal, texto de boas-vindas e trilha
            sonora personalizada.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
          {/* Card 1: Página de Envio das Amostras */}
          <div className="border border-stone-200 flex flex-col justify-between overflow-hidden">
            <div>
              <div className="aspect-[16/9] overflow-hidden bg-stone-100 relative">
                <img
                  src={DEMO_PROOFING_ALBUM.coverUrl}
                  alt="Demonstração da Página de Envio das Amostras"
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-black/70 via-black/20 to-transparent" />
                <div className="absolute bottom-4 left-5 right-5 text-white">
                  <p className="text-[11px] tracking-widest uppercase text-white/80">
                    Página 01 · Seleção protegida
                  </p>
                  <h3 className="font-cursive-great text-4xl font-normal mt-0.5">
                    Envio das Amostras
                  </h3>
                </div>
              </div>

              <div className="p-6 sm:p-7 space-y-3">
                <p className="text-sm text-stone-600 leading-relaxed">
                  O cliente amplia cada imagem bloqueada para download, marca as fotos escolhidas,
                  sinaliza favoritas com o coração, visualiza as indicações do fotógrafo e deixa
                  comentários de tratamento.
                </p>
                <div className="flex items-center gap-2 text-xs text-stone-500 pt-1">
                  <Lock className="w-3.5 h-3.5" />
                  <span>Amostras protegidas · Música romântica · Abertura 5s</span>
                </div>
              </div>
            </div>

            <div className="px-6 sm:px-7 pb-6">
              <button
                type="button"
                onClick={() => onOpenAlbumSlug(DEMO_PROOFING_ALBUM.id)}
                className="inline-flex items-center gap-2 px-5 py-2.5 text-xs font-medium bg-stone-900 text-white hover:bg-stone-800 transition-colors cursor-pointer"
              >
                <span>Ver demonstração de Amostras</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          {/* Card 2: Página de Entrega das Fotos */}
          <div className="border border-stone-200 flex flex-col justify-between overflow-hidden">
            <div>
              <div className="aspect-[16/9] overflow-hidden bg-stone-100 relative">
                <img
                  src={GALLERY_ASSETS.coupleWindow}
                  alt="Demonstração da Página de Entrega das Fotos"
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-black/70 via-black/20 to-transparent" />
                <div className="absolute bottom-4 left-5 right-5 text-white">
                  <p className="text-[11px] tracking-widest uppercase text-white/80">
                    Página 02 · Alta Resolução
                  </p>
                  <h3 className="font-cursive-alex text-4xl font-normal mt-0.5">
                    Entrega das Fotos
                  </h3>
                </div>
              </div>

              <div className="p-6 sm:p-7 space-y-3">
                <p className="text-sm text-stone-600 leading-relaxed">
                  Fotos finalizadas prontas para baixar em duas resoluções — Máxima para grandes
                  impressões e Otimizada para redes sociais — com opção de Baixar Todas em ZIP.
                </p>
                <div className="flex items-center gap-2 text-xs text-stone-500 pt-1">
                  <Download className="w-3.5 h-3.5" />
                  <span>Resolução Máxima & Otimizada · Baixar Todas em ZIP</span>
                </div>
              </div>
            </div>

            <div className="px-6 sm:px-7 pb-6">
              <button
                type="button"
                onClick={() => onOpenAlbumSlug(DEMO_DELIVERY_ALBUM.id)}
                className="inline-flex items-center gap-2 px-5 py-2.5 text-xs font-medium border border-stone-900 text-stone-900 hover:bg-stone-900 hover:text-white transition-colors cursor-pointer"
              >
                <span>Ver demonstração de Entrega</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* Subtle Footer with the 5 Fixed Menu Links */}
      <footer className="border-t border-stone-200 py-10">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-stone-500">
          <p>© {new Date().getFullYear()} Galeria Thiago Carvalho · Fotografia Autoral</p>
          <div className="flex flex-wrap items-center gap-5">
            {(
              [
                ['sobre', 'Sobre o Fotógrafo'],
                ['contato', 'Contato'],
                ['portfolio', 'Portfólio'],
                ['dicas', 'Dicas'],
                ['avaliacoes', 'Avaliações'],
              ] as [MenuSectionId, string][]
            ).map(([id, label]) => (
              <button
                key={id}
                type="button"
                onClick={() => onSelectSection(id)}
                className="hover:text-stone-900 transition-colors cursor-pointer"
              >
                {label}
              </button>
            ))}
          </div>
        </div>
      </footer>
    </div>
  );
};
