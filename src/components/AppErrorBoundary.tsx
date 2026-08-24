import React from 'react';

type State = { hasError: boolean };

export class AppErrorBoundary extends React.Component<React.PropsWithChildren, State> {
  state: State = { hasError: false };

  static getDerivedStateFromError(): State {
    return { hasError: true };
  }

  componentDidCatch(error: unknown) {
    // Keep the browser response generic: do not expose stack traces or internal data to users.
    console.error('[AuctionVerse] Unexpected render failure', error instanceof Error ? error.message : 'Unknown error');
  }

  render() {
    if (this.state.hasError) {
      return (
        <main className="min-h-screen bg-[#0b1118] px-4 py-16 text-white">
          <div className="mx-auto max-w-xl border border-slate-700 bg-slate-900 p-6">
            <div className="text-[10px] font-black uppercase tracking-[0.14em] text-blue-400">Application error</div>
            <h1 className="mt-2 text-3xl font-black">Something went wrong</h1>
            <p className="mt-3 text-sm leading-relaxed text-slate-400">AuctionVerse could not render this screen safely. Reload once, or open the Help Center if the problem continues.</p>
            <div className="mt-5 flex flex-wrap gap-2">
              <button type="button" onClick={() => window.location.reload()} className="min-h-[42px] bg-blue-600 px-4 text-xs font-black uppercase tracking-[0.08em] text-white">Reload</button>
              <a href="/help/" className="inline-flex min-h-[42px] items-center border border-slate-700 px-4 text-xs font-bold text-slate-200">Help Center</a>
              <a href="/500/" className="inline-flex min-h-[42px] items-center border border-slate-700 px-4 text-xs font-bold text-slate-200">Error page</a>
            </div>
          </div>
        </main>
      );
    }

    return this.props.children;
  }
}
