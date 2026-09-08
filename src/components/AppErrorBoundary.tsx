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
          <div className="mx-auto max-w-xl border border-[#17305e] bg-[#03122f] p-6">
            <div className="text-[11px] font-bold normal-case tracking-normal text-[#29d39c]">Application error</div>
            <h1 className="mt-2 av-page-title">Something went wrong</h1>
            <p className="mt-3 text-[#a8b4ca] text-[13px] leading-6">AuctionVerse could not render this screen safely. Reload once, or open the Help Center if the problem continues.</p>
            <div className="mt-5 flex flex-wrap gap-2">
              <button type="button" onClick={() => window.location.reload()} className="min-h-[42px] bg-[#29d39c] px-4 text-xs normal-case tracking-normal transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#29d39c] text-[#06253c] font-black hover:bg-[#36dcaa]">Reload</button>
              <a href="/help/" className="inline-flex min-h-[42px] items-center border border-[#17305e] px-4 text-xs font-bold text-[#f5f8ff]">Help Center</a>
              <a href="/500/" className="inline-flex min-h-[42px] items-center border border-[#17305e] px-4 text-xs font-bold text-[#f5f8ff]">Error page</a>
            </div>
          </div>
        </main>
      );
    }

    return this.props.children;
  }
}
