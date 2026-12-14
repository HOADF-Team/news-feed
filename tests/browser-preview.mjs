import { chromium } from "playwright";

const browser = await chromium.launch({ headless: true });
const page = await browser.newPage({ viewport: { width: 1440, height: 1100 }, deviceScaleFactor: 1 });
const errors = [];
page.on("pageerror", (error) => errors.push(error.message));

await page.route("**/config.js", async (route) => {
  await route.fulfill({
    contentType: "application/javascript",
    body: 'window.NEWS_FEED_CONFIG = Object.freeze({ apiUrl: "https://example.supabase.co/rest/v1/public_news_feed", apiKey: "sb_publishable_test" });'
  });
});
await page.route("**/rest/v1/public_news_feed*", async (route) => {
  if (route.request().method() !== "GET") throw new Error("Feed must be read-only");
  if (route.request().headers().apikey !== "sb_publishable_test") throw new Error("Public API key header missing");
  await route.fulfill({ status: 200, contentType: "application/json", body: "[]" });
});

try {
  await page.goto("http://127.0.0.1:4173", { waitUntil: "networkidle" });
  await page.screenshot({ path: "preview-desktop.png", fullPage: true });

  if (!(await page.getByRole("heading", { name: /Рынки\./ }).isVisible())) {
    throw new Error("Не найден главный заголовок");
  }
  if (!(await page.getByText("Пока нет опубликованных новостей").isVisible())) {
    throw new Error("Не отображается безопасное состояние без API");
  }

  const theme = page.getByRole("combobox", { name: "Тема оформления" });
  if ((await theme.inputValue()) !== "finance") {
    throw new Error("По умолчанию должна включаться финансовая тема");
  }

  await theme.selectOption("dark");
  if ((await page.locator("html").getAttribute("data-theme")) !== "dark") {
    throw new Error("Тёмная тема не применилась");
  }
  if ((await page.evaluate(() => localStorage.getItem("news-feed-theme"))) !== "dark") {
    throw new Error("Выбранная тема не сохранена");
  }

  await theme.selectOption("light");
  if ((await page.locator("html").getAttribute("data-theme")) !== "light") {
    throw new Error("Светлая тема не применилась");
  }

  await page.reload({ waitUntil: "networkidle" });
  if ((await page.locator("html").getAttribute("data-theme")) !== "light") {
    throw new Error("Выбранная тема не восстановилась после перезагрузки");
  }

  await page.getByRole("button", { name: "Криптовалюты" }).click();
  if ((await page.getByRole("button", { name: "Криптовалюты" }).getAttribute("aria-pressed")) !== "true") {
    throw new Error("Фильтр не обновил состояние доступности");
  }

  await page.setViewportSize({ width: 390, height: 844 });
  await page.screenshot({ path: "preview-mobile.png", fullPage: true });

  const dimensions = await page.evaluate(() => ({
    viewport: document.documentElement.clientWidth,
    content: document.documentElement.scrollWidth
  }));
  if (dimensions.content > dimensions.viewport) {
    throw new Error(`Горизонтальная прокрутка на мобильном: ${JSON.stringify(dimensions)}`);
  }
  if (errors.length) throw new Error(errors.join("\n"));


  
  // API request is GET-only and sends only the configured public API key.
  await page.route("**/rest/v1/public_news_feed*", async (route) => {
    const request = route.request();
    if (request.method() !== "GET") throw new Error("Feed must be read-only");
    if (request.headers().apikey !== "sb_publishable_test") throw new Error("Public API key header missing");
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify([{
        id: "feed-test-1",
        title: "Тестовая финансовая новость",
        summary: "Проверка безопасного чтения.",
        category: "finance",
        source_name: "Тестовый источник",
        source_url: "https://publisher.example/news/1",
        published_at: new Date().toISOString(),
        public_expires_at: new Date(Date.now() + 30 * 60 * 1000).toISOString()
      }])
    });
  });

  await page.reload({ waitUntil: "networkidle" });
  if (!(await page.getByText("Тестовая финансовая новость").isVisible())) {
    throw new Error("Supabase feed response was not rendered");
  }

  console.log("Browser smoke test passed: themes, persistence, desktop/mobile layout, empty state, filters and mocked read-only feed.");

} finally {
  await browser.close();
}
