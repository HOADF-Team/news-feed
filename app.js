(() => {
  "use strict";

  const config = window.NEWS_FEED_CONFIG || {};
  const REFRESH_INTERVAL_MS = 60_000;
  const MAX_ITEMS = 100;
  const THEME_STORAGE_KEY = "news-feed-theme";
  const THEMES = ["finance", "light", "dark"];
  const elements = {
    list: document.querySelector("#news-list"),
    status: document.querySelector("#feed-status"),
    count: document.querySelector("#result-count"),
    search: document.querySelector("#search"),
    theme: document.querySelector("#theme-select"),
    filters: [...document.querySelectorAll("[data-category]")]
  };

  let newsItems = [];
  let activeCategory = "all";
  let requestInProgress = false;

  function applyTheme(theme, persist = false) {
    const selectedTheme = THEMES.includes(theme) ? theme : "finance";
    document.documentElement.dataset.theme = selectedTheme;
    if (elements.theme) elements.theme.value = selectedTheme;
    if (persist) {
      try {
        window.localStorage.setItem(THEME_STORAGE_KEY, selectedTheme);
      } catch {
        // Theme switching remains functional when browser storage is unavailable.
      }
    }
  }

  function initializeTheme() {
    let savedTheme = null;
    try {
      savedTheme = window.localStorage.getItem(THEME_STORAGE_KEY);
    } catch {
      // Use the default theme when browser storage is unavailable.
    }
    applyTheme(THEMES.includes(savedTheme) ? savedTheme : "finance");
  }

  function setStatus(title, message, kind = "info", countText = "Нет доступных публикаций") {
    elements.status.hidden = false;
    elements.status.dataset.kind = kind;
    elements.status.replaceChildren();

    const icon = document.createElement("span");
    icon.className = "status-icon";
    icon.setAttribute("aria-hidden", "true");
    icon.textContent = kind === "error" ? "!" : "↗";

    const heading = document.createElement("h3");
    heading.textContent = title;

    const paragraph = document.createElement("p");
    paragraph.textContent = message;

    elements.status.append(icon, heading, paragraph);
    elements.list.replaceChildren();
    elements.count.textContent = countText;
  }

  function safeHttpsUrl(value) {
    if (typeof value !== "string") return null;
    try {
      const url = new URL(value);
      return url.protocol === "https:" ? url.href : null;
    } catch {
      return null;
    }
  }

  function validDate(value) {
    if (typeof value !== "string" && typeof value !== "number") return false;
    return Number.isFinite(new Date(value).getTime());
  }

  function isCurrent(item, now = Date.now()) {
    const expiry = new Date(item.public_expires_at).getTime();
    return Number.isFinite(expiry) && expiry > now;
  }

  function normalizeItem(item) {
    if (!item || typeof item !== "object") return null;
    const sourceUrl = safeHttpsUrl(item.source_url);
    if (
      typeof item.title !== "string" ||
      !item.title.trim() ||
      !["finance", "crypto"].includes(item.category) ||
      !sourceUrl ||
      !validDate(item.published_at) ||
      !validDate(item.public_expires_at)
    ) {
      return null;
    }

    return {
      id: typeof item.id === "string" ? item.id : "",
      title: item.title.trim(),
      summary: typeof item.summary === "string" ? item.summary : "",
      category: item.category,
      source_name: typeof item.source_name === "string" && item.source_name.trim()
        ? item.source_name.trim()
        : "Первоисточник",
      source_url: sourceUrl,
      published_at: item.published_at,
      public_expires_at: item.public_expires_at
    };
  }

  function formatDate(value) {
    const date = new Date(value);
    return new Intl.DateTimeFormat("ru-RU", {
      day: "2-digit",
      month: "short",
      hour: "2-digit",
      minute: "2-digit"
    }).format(date);
  }

  function render() {
    const query = elements.search.value.trim().toLocaleLowerCase("ru");
    const now = Date.now();
    const visible = newsItems.filter((item) => {
      const categoryMatches = activeCategory === "all" || item.category === activeCategory;
      const text = [item.title, item.summary, item.source_name]
        .join(" ")
        .toLocaleLowerCase("ru");
      return categoryMatches && text.includes(query) && isCurrent(item, now);
    });

    elements.list.replaceChildren();
    elements.count.textContent = `${visible.length} ${visible.length === 1 ? "публикация" : "публикаций"}`;

    if (!visible.length) {
      setStatus(
        newsItems.length ? "Пока нет подходящих новостей" : "Пока нет опубликованных новостей",
        newsItems.length
          ? "По выбранным условиям публикаций нет. Попробуйте изменить фильтр или поисковый запрос."
          : "Новые публикации появятся здесь после прохождения проверок.",
        "info",
        "0 публикаций"
      );
      return;
    }

    elements.status.hidden = true;
    const fragment = document.createDocumentFragment();

    for (const item of visible) {
      const article = document.createElement("article");
      article.className = "news-card";

      const top = document.createElement("div");
      top.className = "news-card-top";

      const category = document.createElement("span");
      category.className = "category-tag";
      category.textContent = item.category === "crypto" ? "КРИПТОВАЛЮТЫ" : "ФИНАНСЫ";

      const date = document.createElement("time");
      date.className = "news-date";
      date.dateTime = new Date(item.published_at).toISOString();
      date.textContent = formatDate(item.published_at);
      top.append(category, date);

      const title = document.createElement("h3");
      title.className = "news-title";
      title.textContent = item.title;
      article.append(top, title);

      if (item.summary) {
        const summary = document.createElement("p");
        summary.className = "news-summary";
        summary.textContent = item.summary;
        article.append(summary);
      }

      const bottom = document.createElement("div");
      bottom.className = "news-card-bottom";

      const source = document.createElement("span");
      source.className = "source-name";
      source.textContent = item.source_name;
      bottom.append(source);

      const link = document.createElement("a");
      link.className = "source-link";
      link.href = item.source_url;
      link.target = "_blank";
      link.rel = "noopener noreferrer";
      link.textContent = "Первоисточник ↗";
      bottom.append(link);

      article.append(bottom);
      fragment.append(article);
    }

    elements.list.append(fragment);
  }

  async function loadNews() {
    if (requestInProgress) return;
    const apiUrl = safeHttpsUrl(config.apiUrl);
    if (!apiUrl) {
      if (!newsItems.length) {
        setStatus(
          "Лента пока не подключена",
          "Интерфейс готов. Для получения новостей нужен отдельный публичный read-only API. Прямой доступ браузера к закрытым таблицам Supabase не используется."
        );
      }
      return;
    }

    requestInProgress = true;
    try {
      const requestUrl = new URL(apiUrl);
      requestUrl.searchParams.set(
        "select",
        "id,title,summary,category,source_name,source_url,published_at,public_expires_at"
      );
      requestUrl.searchParams.set("order", "published_at.desc");
      requestUrl.searchParams.set("limit", String(MAX_ITEMS));

      const headers = { Accept: "application/json" };
      if (typeof config.apiKey === "string" && config.apiKey.trim()) {
        headers.apikey = config.apiKey.trim();
      }
      const response = await fetch(requestUrl, {
        method: "GET",
        headers,
        cache: "no-store",
        signal: AbortSignal.timeout(10_000)
      });
      if (!response.ok) throw new Error(`HTTP ${response.status}`);

      const payload = await response.json();
      const items = Array.isArray(payload) ? payload : payload?.items;
      if (!Array.isArray(items)) throw new Error("Неверный формат ответа API");

      newsItems = items
        .map(normalizeItem)
        .filter((item) => item && isCurrent(item))
        .slice(0, MAX_ITEMS);
      render();
    } catch (error) {
      console.error("Не удалось загрузить публичную ленту:", error);
      if (newsItems.length) {
        render();
        elements.count.textContent += " · данные могут быть не обновлены";
      } else {
        setStatus(
          "Не удалось загрузить новости",
          "Сервис ленты временно недоступен. Попробуйте обновить страницу позже.",
          "error"
        );
      }
    } finally {
      requestInProgress = false;
    }
  }

  elements.theme?.addEventListener("change", (event) => {
    applyTheme(event.target.value, true);
  });

  elements.filters.forEach((button) => {
    button.addEventListener("click", () => {
      activeCategory = button.dataset.category;
      elements.filters.forEach((item) => {
        const selected = item === button;
        item.classList.toggle("is-active", selected);
        item.setAttribute("aria-pressed", String(selected));
      });
      render();
    });
  });

  initializeTheme();
  elements.search.addEventListener("input", render);
  loadNews();
  window.setInterval(loadNews, REFRESH_INTERVAL_MS);
  window.setInterval(render, 15_000);
})();
