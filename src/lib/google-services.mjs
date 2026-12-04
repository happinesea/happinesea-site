/* global window, document */

export function googleServiceFlags(env) {
  const production = env.PUBLICATION_MODE === 'production';
  return {
    analytics: production && env.ANALYTICS_ENABLED === 'true',
    adsense: production && env.ADSENSE_ENABLED === 'true',
  };
}

// Serialized into the common head: do not request Google on local/preview origins.
export function startGoogleService(id, service) {
  if (window.location.origin !== 'https://happinesea.com') return;
  const loaderId = `publication-${service}-loader`;
  if (document.getElementById(loaderId)) return;
  const script = document.createElement('script');
  script.id = loaderId;
  script.async = true;
  if (service === 'analytics') {
    window.dataLayer = window.dataLayer || [];
    window.gtag =
      window.gtag ||
      function () {
        window.dataLayer.push(arguments);
      };
    window.gtag('js', new Date());
    window.gtag('config', id);
    script.src = `https://www.googletagmanager.com/gtag/js?id=${id}`;
  } else {
    script.src = `https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=${id}`;
    script.crossOrigin = 'anonymous';
  }
  document.head.append(script);
}
