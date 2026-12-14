import { chromium } from "playwright";

const browser = await chromium.launch({ headless: true });
const page = await browser.newPage({ viewport: { width: 1440, height: 1100 }, deviceScaleFactor: 1 });
const errors = [];
page.on("pageerror", (error) => errors.push(error.message));

try {
  await page.goto("http://127.0.0.1:4173", { waitUntil: "networkidle" });
  await page.screenshot({ path: "preview-desktop.png", fullPage: true });

  if (!(await page.getByRole("heading", { name: /Рынки\./ }).isVisible())) {
    throw new Error("Не найден главный заголовок");
  }
  if (!(await page.getByText("Лента пока не подключена").isVisible())) {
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

  console.log("Browser smoke test passed: themes, persistence, desktop/mobile layout, initial empty state and category filter.");
} finally {
  await browser.close();
}
