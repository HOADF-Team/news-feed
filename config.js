/*
 * Публичная конфигурация сайта.
 * apiUrl — полный REST URL только на public_news_feed view.
 * apiKey — Supabase publishable key (или legacy anon key).
 * Эти значения доступны посетителям сайта. Никогда не помещайте сюда
 * service_role / secret key, токены AI-провайдеров или пароли.
 */
window.NEWS_FEED_CONFIG = Object.freeze({
  apiUrl: "https://miwmflylcwvpnumrhtqo.supabase.co/rest/v1/public_news_feed",
  apiKey: "sb_publishable_u4C9qE8omHl0eWquHQ4e3w_E_flKXHJ"
});
