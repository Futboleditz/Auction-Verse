(() => {
  const KEY = 'auctionverse.analytics-consent';
  const current = document.getElementById('current-choice');
  const necessary = document.getElementById('necessary-only');
  const allow = document.getElementById('allow-analytics');

  const render = () => {
    const value = localStorage.getItem(KEY);
    if (!current) return;
    current.textContent = value === 'granted'
      ? 'Current choice: analytics allowed.'
      : value === 'denied'
        ? 'Current choice: necessary only.'
        : 'Current choice: not set.';
  };

  necessary?.addEventListener('click', () => {
    localStorage.setItem(KEY, 'denied');
    render();
  });

  allow?.addEventListener('click', () => {
    localStorage.setItem(KEY, 'granted');
    render();
  });

  render();
})();
