(() => {
  "use strict";

  const config = window.NEWS_FEED_CONFIG || {};
  const elements = {
    list: document.querySelector("#news-list"),
    status: document.querySelector("#feed-status"),
    count: document.querySelector("#result-count"),
    search: document.querySelector("#search"),
    filters: [...document.querySelectorAll("[data-category]")]
  };

  let newsItems = [];
  let activeCategory = "all";

  function setStatus(title, message, kind = "info") {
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
    elements.count.textContent = "Нет доступных публикаций";
  }

  function safeHttpUrl(value) {
    try {
      const url = new URL(value);
      return ["https:", "http:"].includes(url.protocol) ? url.href : null;
    } catch {
      return null;
    }
  }

  function formatDate(value) {
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return "Дата не указана";
    return new Intl.DateTimeFormat("ru-RU", {
      day: "2-digit",
      month: "short",
      hour: "2-digit",
      minute: "2-digit"
    }).format(date);
  }

  function isCurrent(item) {
    const expiry = new Date(item.public_expires_at).getTime();
    return Number.isFinite(expiry) && expiry > Date.now();
  }

  function render() {
    const query = elements.search.value.trim().toLocaleLowerCase("ru");
    const visible = newsItems.filter((item) => {
      const categoryMatches = activeCategory === "all" || item.category === activeCategory;
      const text = [item.title, item.summary, item.source_name].filter(Boolean).join(" ").toLocaleLowerCase("ru");
      return categoryMatches && text.includes(query) && isCurrent(item);
    });

    elements.list.replaceChildren();
    elements.count.textContent = visible.length
      ? `${visible.length} ${visible.length === 1 ? "публикация" : "публикаций"}`
      : "Нет публикаций по выбранным условиям";

    if (!visible.length) {
      setStatus("Пока нет подходящих новостей", "Новые публикации появятся здесь после прохождения проверок.");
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
      date.dateTime = item.published_at || "";
      date.textContent = formatDate(item.published_at);
      top.append(category, date);

      const title = document.createElement("h3");
      title.className = "news-title";
      title.textContent = item.title || "Без заголовка";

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
      source.textContent = item.source_name || "Источник не указан";
      bottom.append(source);

      const sourceUrl = safeHttpUrl(item.source_url);
      if (sourceUrl) {
        const link = document.createElement("a");
        link.className = "source-link";
        link.href = sourceUrl;
        link.target = "_blank";
        link.rel = "noopener noreferrer";
        link.textContent = "Первоисточник ↗";
        bottom.append(link);
      }

      article.append(bottom);
      fragment.append(article);
    }

    elements.list.append(fragment);
  }

  async function loadNews() {
    const apiUrl = safeHttpUrl(config.apiUrl);
    if (!apiUrl) {
      setStatus(
        "Лента пока не подключена",
        "Интерфейс готов. Для получения новостей нужен отдельный публичный read-only API; прямой доступ сайта к закрытым таблицам Supabase не используется."
      );
      return;
    }

    setStatus("Загружаем новости", "Получаем актуальные публикации.");
    try {
      const response = await fetch(apiUrl, {
        headers: { Accept: "application/json" },
        cache: "no-store",
        signal: AbortSignal.timeout(10000)
      });
      if (!response.ok) throw new Error(`HTTP ${response.status}`);

      const payload = await response.json();
      const items = Array.isArray(payload) ? payload : payload.items;
      if (!Array.isArray(items)) throw new Error("Неверный формат ответа API");

      newsItems = items.filter((item) =>
        item &&
        typeof item.title === "string" &&
        ["finance", "crypto"].includes(item.category) &&
        safeHttpUrl(item.source_url) &&
        item.published_at &&
        item.public_expires_at &&
        isCurrent(item)
      );

      render();
    } catch (error) {
      console.error("Не удалось загрузить публичную ленту:", error);
      setStatus(
        "Не удалось загрузить новости",
        "Сервис ленты временно недоступен. Попробуйте обновить страницу позже.",
        "error"
      );
    }
  }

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

  elements.search.addEventListener("input", render);
  loadNews();
  window.setInterval(() => {
    if (newsItems.length) render();
  }, 30000);
})();
