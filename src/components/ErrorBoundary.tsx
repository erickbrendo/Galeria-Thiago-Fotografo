import React from 'react';

interface State {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends React.Component<{ children: React.ReactNode }, State> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error): State {
    let message = 'Ocorreu um imprevisto ao carregar esta galeria.';
    try {
      const parsed = JSON.parse(error.message);
      if (parsed?.error?.includes('Missing or insufficient permissions')) {
        message = 'Você não possui permissão para realizar esta ação neste álbum privado.';
      }
    } catch {
      if (error.message) {
        message = error.message;
      }
    }
    return { hasError: true, message };
  }

  componentDidCatch(error: Error) {
    console.error('Galeria ErrorBoundary:', error);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-white text-stone-900 flex items-center justify-center p-6">
          <div className="max-w-md w-full border border-stone-200 p-8 text-center space-y-5">
            <h1 className="font-cursive-great text-4xl text-stone-900">Galeria Thiago Carvalho</h1>
            <p className="text-sm text-stone-600 leading-relaxed">{this.state.message}</p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="px-6 py-2.5 text-sm bg-stone-900 text-white hover:bg-stone-800 transition-colors cursor-pointer"
            >
              Recarregar página
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
