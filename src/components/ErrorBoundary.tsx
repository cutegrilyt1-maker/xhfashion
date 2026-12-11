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
    return {
      hasError: true,
      message: error.message || 'An unexpected error occurred.',
    };
  }

  render() {
    if (this.state.hasError) {
      let friendly = 'Something went wrong while loading this section.';
      try {
        const parsed = JSON.parse(this.state.message);
        if (parsed?.error) {
          friendly = `Database access notice: ${parsed.error}`;
        }
      } catch {
        friendly = this.state.message;
      }

      return (
        <div className="min-h-screen bg-[#FFF9FB] text-[#23131A] flex items-center justify-center p-6">
          <div className="max-w-md w-full bg-white border border-[#EADBCB] p-8 text-center shadow-[0_20px_50px_-24px_rgba(214,51,108,0.16)]">
            <p className="text-[11px] uppercase tracking-[0.26em] text-[#D6336C] font-semibold mb-3">
              XH FASHION
            </p>
            <h1 className="text-2xl font-display font-semibold mb-3 text-[#23131A]">
              Unable to Load View
            </h1>
            <p className="text-sm text-[#7A5E68] mb-6 break-words">{friendly}</p>
            <button
              type="button"
              onClick={() => window.location.assign('/')}
              className="btn-pink-lux inline-flex items-center justify-center px-6 py-3 text-xs font-semibold uppercase tracking-[0.18em]"
            >
              Return to Storefront
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
