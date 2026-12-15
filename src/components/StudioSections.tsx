import React, { useMemo, useState } from 'react';
import {
  ArrowLeft,
  ArrowUpRight,
  Instagram,
  Mail,
  MapPin,
  MessageCircle,
  Star,
  Trash2,
  X,
} from 'lucide-react';
import { createReview, deleteReviewAdmin } from '../lib/galleryService';
import {
  MenuSectionId,
  PortfolioItem,
  Review,
  SCHEMA_LIMITS,
  StudioProfile,
} from '../types';

interface StudioSectionsProps {
  activeSection: MenuSectionId;
  profile: StudioProfile;
  reviews: Review[];
  isAdmin: boolean;
  hasOpenAlbum: boolean;
  onReturnToAlbum: () => void;
  onReviewsChange: (next: Review[]) => void;
}

export const StudioSections: React.FC<StudioSectionsProps> = ({
  activeSection,
  profile,
  reviews,
  isAdmin,
  hasOpenAlbum,
  onReturnToAlbum,
  onReviewsChange,
}) => {
  const [portfolioFilter, setPortfolioFilter] = useState<string>('Todos');
  const [lightboxItem, setLightboxItem] = useState<PortfolioItem | null>(null);
  const [tipFilter, setTipFilter] = useState<'Todas' | 'Preparação' | 'Uso das Fotos'>('Todas');

  // Review form state
  const [clientName, setClientName] = useState('');
  const [sessionType, setSessionType] = useState('Ensaio de Casal');
  const [rating, setRating] = useState(5);
  const [comment, setComment] = useState('');
  const [reviewError, setReviewError] = useState<string | null>(null);
  const [reviewSuccess, setReviewSuccess] = useState<string | null>(null);
  const [submittingReview, setSubmittingReview] = useState(false);

  const portfolioCategories = useMemo(() => {
    const unique = Array.from(new Set(profile.portfolioItems.map((i) => i.category)));
    return ['Todos', ...unique];
  }, [profile.portfolioItems]);

  const filteredPortfolio = useMemo(() => {
    if (portfolioFilter === 'Todos') return profile.portfolioItems;
    return profile.portfolioItems.filter((item) => item.category === portfolioFilter);
  }, [profile.portfolioItems, portfolioFilter]);

  const filteredTips = useMemo(() => {
    if (tipFilter === 'Todas') return profile.tips;
    return profile.tips.filter((t) => t.category === tipFilter);
  }, [profile.tips, tipFilter]);

  const whatsappUrl = useMemo(() => {
    const digits = profile.whatsappNumber.replace(/\D/g, '');
    const msg = encodeURIComponent(profile.whatsappMessage || 'Olá Thiago!');
    return `https://wa.me/${digits}?text=${msg}`;
  }, [profile.whatsappNumber, profile.whatsappMessage]);

  const instagramUrl = useMemo(() => {
    const clean = profile.instagramHandle.replace(/^@/, '').trim();
    return `https://instagram.com/${clean}`;
  }, [profile.instagramHandle]);

  const handleReviewSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setReviewError(null);
    setReviewSuccess(null);

    const trimmedName = clientName.trim();
    const trimmedComment = comment.trim();

    if (trimmedName.length < SCHEMA_LIMITS.REVIEW_NAME_MIN) {
      setReviewError('É obrigatório informar seu nome para publicar uma avaliação.');
      return;
    }
    if (trimmedComment.length < SCHEMA_LIMITS.REVIEW_COMMENT_MIN) {
      setReviewError('Por favor, escreva um comentário sobre sua experiência.');
      return;
    }

    setSubmittingReview(true);
    try {
      const created = await createReview({
        clientName: trimmedName,
        sessionType,
        rating,
        comment: trimmedComment,
      });
      onReviewsChange([created, ...reviews]);
      setClientName('');
      setComment('');
      setRating(5);
      setReviewSuccess('Obrigado pelo seu carinho! Sua avaliação foi publicada.');
    } catch (err) {
      setReviewError(
        err instanceof Error
          ? err.message
          : 'Não foi possível enviar sua avaliação agora. Tente novamente.'
      );
    } finally {
      setSubmittingReview(false);
    }
  };

  const handleDeleteReview = async (review: Review) => {
    if (!isAdmin || review.id.startsWith('seed-')) return;
    try {
      await deleteReviewAdmin(review.id);
      onReviewsChange(reviews.filter((r) => r.id !== review.id));
    } catch {
      setReviewError('Erro ao remover avaliação.');
    }
  };

  return (
    <div className="min-h-[calc(100vh-64px)] bg-white text-stone-900 py-14 sm:py-20">
      <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8">
        {hasOpenAlbum && (
          <div className="mb-10">
            <button
              type="button"
              onClick={onReturnToAlbum}
              className="inline-flex items-center gap-2 text-xs text-stone-500 hover:text-stone-900 transition-colors cursor-pointer"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>Voltar ao seu álbum privado</span>
            </button>
          </div>
        )}

        {/* 1. SOBRE O FOTÓGRAFO */}
        {activeSection === 'sobre' && (
          <section className="grid grid-cols-1 lg:grid-cols-12 gap-12 items-stretch">
            <div className="lg:col-span-5">
              <div className="w-full h-full min-h-[420px] bg-stone-100 overflow-hidden">
                <img
                  src={profile.aboutPhotoUrl}
                  alt={profile.photographerName}
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover object-center"
                />
              </div>
            </div>

            <div className="lg:col-span-7 flex flex-col justify-center space-y-6 lg:pl-6">
              <p className="text-xs tracking-[0.22em] uppercase text-stone-500">
                Sobre o Fotógrafo
              </p>
              <h1 className="font-cursive-great text-5xl sm:text-6xl text-stone-900 font-normal leading-tight">
                {profile.photographerName}
              </h1>
              <p className="font-serif-cormorant text-2xl sm:text-3xl text-stone-800 leading-snug">
                {profile.aboutHeadline}
              </p>
              <div className="text-sm sm:text-base text-stone-600 leading-relaxed whitespace-pre-line space-y-4">
                {profile.aboutBio}
              </div>

              <div className="pt-6 border-t border-stone-200 grid grid-cols-3 gap-6">
                <div>
                  <p className="font-serif-cormorant text-3xl text-stone-900 tabular-nums">9+</p>
                  <p className="text-xs text-stone-500 mt-1">Anos de fotografia autoral</p>
                </div>
                <div>
                  <p className="font-serif-cormorant text-3xl text-stone-900 tabular-nums">420+</p>
                  <p className="text-xs text-stone-500 mt-1">Ensaios e histórias registradas</p>
                </div>
                <div>
                  <p className="font-serif-cormorant text-3xl text-stone-900 tabular-nums">100%</p>
                  <p className="text-xs text-stone-500 mt-1">Tratamento artesanal</p>
                </div>
              </div>
            </div>
          </section>
        )}

        {/* 2. CONTATO */}
        {activeSection === 'contato' && (
          <section className="max-w-4xl mx-auto space-y-12">
            <div className="text-center space-y-4">
              <p className="text-xs tracking-[0.22em] uppercase text-stone-500">Contato</p>
              <h1 className="font-cursive-great text-5xl sm:text-6xl text-stone-900 font-normal">
                Vamos conversar sobre o seu ensaio
              </h1>
              <p className="text-sm sm:text-base text-stone-600 max-w-xl mx-auto leading-relaxed">
                Atendimento personalizado para ensaios de casal, gestante, retratos corporativos,
                moda e família. Escolha o canal mais prático para falar diretamente comigo.
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              {/* WhatsApp Direct */}
              <a
                href={whatsappUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="group border border-stone-200 p-8 flex flex-col justify-between space-y-6 hover:border-stone-900 transition-colors"
              >
                <div className="flex items-center justify-between">
                  <MessageCircle className="w-6 h-6 text-stone-900" />
                  <ArrowUpRight className="w-4 h-4 text-stone-400 group-hover:text-stone-900 transition-colors" />
                </div>
                <div className="space-y-2">
                  <h2 className="font-serif-cormorant text-2xl text-stone-900">WhatsApp Direto</h2>
                  <p className="text-sm text-stone-600">
                    Resposta rápida para orçamentos, datas disponíveis e dúvidas sobre seu álbum.
                  </p>
                  <p className="text-xs text-stone-500 pt-2 tabular-nums">
                    +{profile.whatsappNumber}
                  </p>
                </div>
              </a>

              {/* Instagram */}
              <a
                href={instagramUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="group border border-stone-200 p-8 flex flex-col justify-between space-y-6 hover:border-stone-900 transition-colors"
              >
                <div className="flex items-center justify-between">
                  <Instagram className="w-6 h-6 text-stone-900" />
                  <ArrowUpRight className="w-4 h-4 text-stone-400 group-hover:text-stone-900 transition-colors" />
                </div>
                <div className="space-y-2">
                  <h2 className="font-serif-cormorant text-2xl text-stone-900">Instagram</h2>
                  <p className="text-sm text-stone-600">
                    Acompanhe os ensaios recentes, bastidores e novidades do estúdio.
                  </p>
                  <p className="text-xs text-stone-500 pt-2">{profile.instagramHandle}</p>
                </div>
              </a>

              {/* Email */}
              <a
                href={`mailto:${profile.contactEmail}`}
                className="group border border-stone-200 p-8 flex flex-col justify-between space-y-6 hover:border-stone-900 transition-colors"
              >
                <div className="flex items-center justify-between">
                  <Mail className="w-6 h-6 text-stone-900" />
                  <ArrowUpRight className="w-4 h-4 text-stone-400 group-hover:text-stone-900 transition-colors" />
                </div>
                <div className="space-y-2">
                  <h2 className="font-serif-cormorant text-2xl text-stone-900">E-mail Profissional</h2>
                  <p className="text-sm text-stone-600">
                    Ideal para propostas editoriais, marcas, campanhas corporativas e parcerias.
                  </p>
                  <p className="text-xs text-stone-500 pt-2">{profile.contactEmail}</p>
                </div>
              </a>

              {/* Location */}
              <div className="border border-stone-200 p-8 flex flex-col justify-between space-y-6">
                <MapPin className="w-6 h-6 text-stone-900" />
                <div className="space-y-2">
                  <h2 className="font-serif-cormorant text-2xl text-stone-900">Estúdio & Atendimento</h2>
                  <p className="text-sm text-stone-600">{profile.city}</p>
                  <p className="text-xs text-stone-500 pt-2">
                    Segunda a Sábado · 09h às 19h (com hora marcada)
                  </p>
                </div>
              </div>
            </div>
          </section>
        )}

        {/* 3. PORTFÓLIO */}
        {activeSection === 'portfolio' && (
          <section className="space-y-10">
            <div className="text-center space-y-4 max-w-2xl mx-auto">
              <p className="text-xs tracking-[0.22em] uppercase text-stone-500">Portfólio</p>
              <h1 className="font-cursive-great text-5xl sm:text-6xl text-stone-900 font-normal">
                Segmentos & Olhar Autoral
              </h1>
              <p className="text-sm sm:text-base text-stone-600">
                Uma seleção curada dos segmentos fotografados por Thiago Carvalho: casal, gestante,
                moda, corporativo e retratos fine art.
              </p>
            </div>

            {/* Category filter tabs */}
            <div className="flex flex-wrap items-center justify-center gap-2">
              {portfolioCategories.map((cat) => {
                const active = portfolioFilter === cat;
                return (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => setPortfolioFilter(cat)}
                    className={`px-4 py-2 text-xs border transition-colors cursor-pointer whitespace-nowrap ${
                      active
                        ? 'bg-stone-900 text-white border-stone-900'
                        : 'border-stone-200 text-stone-600 hover:border-stone-900 hover:text-stone-900'
                    }`}
                  >
                    {cat}
                  </button>
                );
              })}
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-8">
              {filteredPortfolio.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setLightboxItem(item)}
                  className="group text-left border border-stone-200 hover:border-stone-400 transition-colors overflow-hidden cursor-pointer flex flex-col"
                >
                  <div className="aspect-[4/3] w-full overflow-hidden bg-stone-100">
                    <img
                      src={item.url}
                      alt={item.title}
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-[1.03]"
                    />
                  </div>
                  <div className="p-5 space-y-2 flex-1">
                    <p className="text-xs text-stone-500">{item.category}</p>
                    <h2 className="font-serif-cormorant text-2xl text-stone-900">{item.title}</h2>
                    <p className="text-xs text-stone-600 leading-relaxed">{item.caption}</p>
                  </div>
                </button>
              ))}
            </div>

            {lightboxItem && (
              <div
                className="fixed inset-0 z-50 bg-stone-950/95 text-white flex flex-col items-center justify-center p-6"
                onClick={() => setLightboxItem(null)}
              >
                <button
                  type="button"
                  onClick={() => setLightboxItem(null)}
                  aria-label="Fechar foto"
                  className="absolute top-6 right-6 p-2 text-stone-300 hover:text-white cursor-pointer"
                >
                  <X className="w-6 h-6" />
                </button>
                <div
                  className="max-w-4xl w-full space-y-4 text-center"
                  onClick={(e) => e.stopPropagation()}
                >
                  <img
                    src={lightboxItem.url}
                    alt={lightboxItem.title}
                    referrerPolicy="no-referrer"
                    className="max-h-[75vh] mx-auto object-contain"
                  />
                  <div className="space-y-1">
                    <p className="text-xs text-stone-400">{lightboxItem.category}</p>
                    <h3 className="font-serif-cormorant text-2xl text-white">{lightboxItem.title}</h3>
                    <p className="text-xs text-stone-300 max-w-xl mx-auto">{lightboxItem.caption}</p>
                  </div>
                </div>
              </div>
            )}
          </section>
        )}

        {/* 4. DICAS */}
        {activeSection === 'dicas' && (
          <section className="max-w-4xl mx-auto space-y-10">
            <div className="text-center space-y-4">
              <p className="text-xs tracking-[0.22em] uppercase text-stone-500">Guia do Cliente</p>
              <h1 className="font-cursive-great text-5xl sm:text-6xl text-stone-900 font-normal">
                Dicas para seu Ensaio e suas Fotos
              </h1>
              <p className="text-sm sm:text-base text-stone-600 max-w-xl mx-auto">
                Orientações simples para você se preparar com leveza antes da sessão e aproveitar ao
                máximo cada imagem depois da entrega.
              </p>
            </div>

            <div className="flex items-center justify-center gap-2">
              {(['Todas', 'Preparação', 'Uso das Fotos'] as const).map((cat) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setTipFilter(cat)}
                  className={`px-4 py-2 text-xs border transition-colors cursor-pointer whitespace-nowrap ${
                    tipFilter === cat
                      ? 'bg-stone-900 text-white border-stone-900'
                      : 'border-stone-200 text-stone-600 hover:border-stone-900'
                  }`}
                >
                  {cat}
                </button>
              ))}
            </div>

            <div className="divide-y divide-stone-200 border-y border-stone-200">
              {filteredTips.map((tip, index) => (
                <div key={tip.id} className="py-8 grid grid-cols-1 md:grid-cols-12 gap-4 md:gap-8">
                  <div className="md:col-span-4 space-y-1">
                    <p className="text-xs text-stone-500 tabular-nums">
                      {String(index + 1).padStart(2, '0')} · {tip.category}
                    </p>
                    <h2 className="font-serif-cormorant text-2xl text-stone-900 leading-snug">
                      {tip.title}
                    </h2>
                  </div>
                  <div className="md:col-span-8">
                    <p className="text-sm sm:text-base text-stone-600 leading-relaxed">
                      {tip.content}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          </section>
        )}

        {/* 5. AVALIAÇÕES */}
        {activeSection === 'avaliacoes' && (
          <section className="space-y-14">
            <div className="text-center space-y-4 max-w-2xl mx-auto">
              <p className="text-xs tracking-[0.22em] uppercase text-stone-500">Avaliações</p>
              <h1 className="font-cursive-great text-5xl sm:text-6xl text-stone-900 font-normal">
                O que dizem nossos clientes
              </h1>
              <p className="text-sm sm:text-base text-stone-600">
                Cada depoimento reflete a experiência vivida durante o ensaio e na entrega das
                fotografias. Deixe também a sua avaliação abaixo.
              </p>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-12 items-start">
              {/* Left: Review submission form (mandatory client name) */}
              <form
                onSubmit={handleReviewSubmit}
                className="lg:col-span-5 border border-stone-200 p-6 sm:p-8 space-y-5"
              >
                <div className="space-y-1">
                  <h2 className="font-serif-cormorant text-2xl text-stone-900">
                    Deixe sua avaliação
                  </h2>
                  <p className="text-xs text-stone-500">
                    Para publicar seu comentário, é obrigatório informar seu nome.
                  </p>
                </div>

                {reviewError && (
                  <p className="text-xs text-red-700 bg-red-50 border border-red-200 px-3.5 py-2.5">
                    {reviewError}
                  </p>
                )}

                {reviewSuccess && (
                  <p className="text-xs text-emerald-800 bg-emerald-50 border border-emerald-200 px-3.5 py-2.5">
                    {reviewSuccess}
                  </p>
                )}

                <div className="space-y-1.5">
                  <label htmlFor="rev-name" className="block text-xs font-medium text-stone-700">
                    Seu nome <span className="text-red-700">*</span>
                  </label>
                  <input
                    id="rev-name"
                    type="text"
                    required
                    minLength={SCHEMA_LIMITS.REVIEW_NAME_MIN}
                    maxLength={SCHEMA_LIMITS.REVIEW_NAME_MAX}
                    value={clientName}
                    onChange={(e) => setClientName(e.target.value)}
                    placeholder="Ex.: Ana Paula & Lucas"
                    className="w-full px-3.5 py-2.5 text-sm border border-stone-300 focus:outline-none focus:border-stone-900"
                  />
                </div>

                <div className="space-y-1.5">
                  <label htmlFor="rev-session" className="block text-xs font-medium text-stone-700">
                    Tipo de ensaio
                  </label>
                  <select
                    id="rev-session"
                    value={sessionType}
                    onChange={(e) => setSessionType(e.target.value)}
                    className="w-full px-3.5 py-2.5 text-sm border border-stone-300 bg-white focus:outline-none focus:border-stone-900"
                  >
                    <option value="Ensaio de Casal">Ensaio de Casal</option>
                    <option value="Ensaio Gestante">Ensaio Gestante</option>
                    <option value="Editorial de Moda">Editorial de Moda</option>
                    <option value="Retrato Corporativo">Retrato Corporativo</option>
                    <option value="Ensaio de Família">Ensaio de Família</option>
                    <option value="Retrato Pessoal">Retrato Pessoal</option>
                  </select>
                </div>

                <div className="space-y-1.5">
                  <span className="block text-xs font-medium text-stone-700">Sua nota</span>
                  <div className="flex items-center gap-1.5">
                    {[1, 2, 3, 4, 5].map((star) => (
                      <button
                        key={star}
                        type="button"
                        onClick={() => setRating(star)}
                        aria-label={`${star} estrelas`}
                        className="p-1 cursor-pointer"
                      >
                        <Star
                          className="w-5 h-5"
                          fill={star <= rating ? '#1C1917' : 'none'}
                          stroke="#1C1917"
                        />
                      </button>
                    ))}
                  </div>
                </div>

                <div className="space-y-1.5">
                  <label htmlFor="rev-comment" className="block text-xs font-medium text-stone-700">
                    Seu comentário <span className="text-red-700">*</span>
                  </label>
                  <textarea
                    id="rev-comment"
                    required
                    rows={4}
                    minLength={SCHEMA_LIMITS.REVIEW_COMMENT_MIN}
                    maxLength={SCHEMA_LIMITS.REVIEW_COMMENT_MAX}
                    value={comment}
                    onChange={(e) => setComment(e.target.value)}
                    placeholder="Conte como foi sua experiência com o ensaio e o resultado das fotos..."
                    className="w-full px-3.5 py-2.5 text-sm border border-stone-300 focus:outline-none focus:border-stone-900 resize-none"
                  />
                </div>

                <button
                  type="submit"
                  disabled={submittingReview}
                  className="w-full py-3 text-xs font-medium tracking-wide bg-stone-900 text-white hover:bg-stone-800 transition-colors disabled:opacity-50 cursor-pointer"
                >
                  {submittingReview ? 'Publicando avaliação...' : 'Publicar avaliação'}
                </button>
              </form>

              {/* Right: Existing Reviews List */}
              <div className="lg:col-span-7 divide-y divide-stone-200 border-t border-stone-200">
                {reviews.length === 0 ? (
                  <p className="py-12 text-sm text-stone-500 text-center">
                    Ainda não há avaliações publicadas. Seja o primeiro a compartilhar sua experiência.
                  </p>
                ) : (
                  reviews.map((rev) => (
                    <article key={rev.id} className="py-7 space-y-3">
                      <div className="flex items-start justify-between gap-4">
                        <div>
                          <h3 className="font-serif-cormorant text-2xl text-stone-900">
                            {rev.clientName}
                          </h3>
                          <div className="flex items-center gap-2 text-xs text-stone-500 mt-0.5">
                            <span>{rev.sessionType}</span>
                            <span aria-hidden="true">·</span>
                            <span>{rev.displayDate || 'Cliente verificado'}</span>
                          </div>
                        </div>

                        <div className="flex items-center gap-3 shrink-0">
                          <div className="flex items-center gap-0.5" aria-label={`Nota ${rev.rating} de 5`}>
                            {[1, 2, 3, 4, 5].map((s) => (
                              <Star
                                key={s}
                                className="w-3.5 h-3.5"
                                fill={s <= rev.rating ? '#1C1917' : 'none'}
                                stroke="#1C1917"
                              />
                            ))}
                          </div>
                          {isAdmin && !rev.id.startsWith('seed-') && (
                            <button
                              type="button"
                              onClick={() => handleDeleteReview(rev)}
                              title="Remover avaliação"
                              className="p-1 text-stone-400 hover:text-red-700 cursor-pointer"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          )}
                        </div>
                      </div>

                      <p className="text-sm sm:text-base text-stone-600 leading-relaxed">
                        “{rev.comment}”
                      </p>
                    </article>
                  ))
                )}
              </div>
            </div>
          </section>
        )}
      </div>
    </div>
  );
};
