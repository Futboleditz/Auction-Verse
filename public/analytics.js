/* Google tag (gtag.js): shared by the app and standalone public pages. */
(function () {
  if (window.auctionverseInitializeAnalytics) return;
  var id = 'G-7WZVLNHQFT';
  var key = 'auctionverse.analytics-consent';
  window.dataLayer = window.dataLayer || [];
  window.gtag = window.gtag || function () { window.dataLayer.push(arguments); };
  function consent() {
    try { return window.localStorage.getItem(key) === 'granted' ? 'granted' : 'denied'; }
    catch (_) { return 'denied'; }
  }
  function settings() {
    return { analytics_storage: consent(), ad_storage: 'denied',
      ad_user_data: 'denied', ad_personalization: 'denied' };
  }
  window.gtag('consent', 'default', settings());
  window.auctionverseInitializeAnalytics = function () {
    if (consent() !== 'granted') return;
    if (document.querySelector('script[data-auctionverse-ga="' + id + '"]')) return;
    window.gtag('js', new Date());
    window.gtag('config', id, {
      anonymize_ip: true, allow_google_signals: false,
      allow_ad_personalization_signals: false
    });
    var script = document.createElement('script');
    script.async = true;
    script.src = 'https://www.googletagmanager.com/gtag/js?id=' + id;
    script.dataset.auctionverseGa = id;
    document.head.appendChild(script);
  };
  function update() {
    window.gtag('consent', 'update', settings());
    window.auctionverseInitializeAnalytics();
  }
  window.addEventListener('auctionverse:analytics-consent', update);
  window.addEventListener('storage', function (event) {
    if (event.key === key || event.key === null) update();
  });
  window.auctionverseInitializeAnalytics();
})();
