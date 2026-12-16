import assert from "node:assert/strict";
import { chromium } from "playwright";

const origin = "http://127.0.0.1:4173";
const productName = "5 Mukhi Rudraksha";
const browser = await chromium.launch({
  executablePath: process.env.CHROME_PATH || undefined,
  headless: true
});

async function checkFloatingAssistant(page) {
  await page.getByRole("button", { name: "Open Aura AI Shopping and Vedic Guide" }).click();
  const panel = page.locator("#aura-ai-floating-panel");
  await panel.getByRole("tab", { name: "Quick AI" }).waitFor();
  const input = panel.getByRole("textbox", { name: "अपना प्रश्न लिखें" });
  await input.waitFor();
  await panel.getByRole("tab", { name: "AI Panditji" }).click();
  const shortcuts = panel.getByRole("group", { name: "Chat shortcuts" });
  await shortcuts.getByRole("button", { name: "Kundli", exact: true }).click();
  const birthForm = panel.getByRole("region", { name: "कुंडली (जन्म विवरण)" });
  await birthForm.getByRole("textbox", { name: "नाम" }).waitFor();
  await birthForm.getByRole("button", { name: "Close कुंडली (जन्म विवरण)" }).click();

  await shortcuts.getByRole("button", { name: "Saved", exact: true }).click();
  const saved = page.locator("#aura-ai-saved-kundali-modal");
  await saved.waitFor();
  await saved.getByRole("button", { name: "सेव कुंडली बंद करें" }).click();
  await saved.waitFor({ state: "hidden" });

  await panel.getByRole("button", { name: "History", exact: true }).click();
  const history = page.locator("#aura-ai-chat-history-modal");
  await history.waitFor();
  await history.getByRole("button", { name: "चैट हिस्ट्री बंद करें" }).click();
  await history.waitFor({ state: "hidden" });

  await shortcuts.getByRole("button", { name: "Tools", exact: true }).click();
  await panel.getByRole("button", { name: "Guna Milan", exact: true }).click();
  const tools = page.getByRole("dialog", { name: "वैदिक टूल्स" });
  await tools.getByRole("button", { name: /अंक ज्योतिष/ }).waitFor();
  await tools.getByRole("button", { name: "Close Vedic Tools" }).click();
  await tools.waitFor({ state: "hidden" });

  await shortcuts.getByRole("button", { name: "Notes", exact: true }).click();
  const notes = page.getByRole("dialog", { name: "नोटपैड" });
  await notes.waitFor();
  await notes.getByRole("button", { name: "नोटपैड बंद करें" }).click();

  const question = "नमस्ते, रुद्राक्ष की देखभाल कैसे करें?";
  await input.fill(question);
  assert.equal(await input.evaluate(element => getComputedStyle(element).color), "rgb(0, 0, 0)");
  await panel.getByRole("button", { name: "Send message" }).click();
  const bubble = panel.locator(".aura-ai-msg-user .aura-ai-msg-text").filter({ hasText: question });
  const sentText = bubble.getByText(question, { exact: true });
  await sentText.waitFor({ state: "visible" });
  assert.equal(
    await sentText.evaluate(element => getComputedStyle(element).color),
    "rgb(0, 0, 0)",
    "Sent text in the floating chat should be black"
  );

  await panel.getByRole("button", { name: "Close", exact: true }).click();
  await panel.waitFor({ state: "hidden" });
}

async function checkFullPageAssistant(page) {
  await page.goto(origin + "/aura-ai");
  const input = page.getByRole("textbox", { name: "अपना प्रश्न लिखें" });
  const question = "रुद्राक्ष की देखभाल कैसे करें?\nHow should I store it?";
  await input.fill(question);
  assert.equal(await input.evaluate(element => getComputedStyle(element).color), "rgb(0, 0, 0)");
  await input.dispatchEvent("keydown", { key: "Enter", isComposing: true });
  assert.equal(await input.inputValue(), question);

  await page.locator(".aura-ai-page-messages").dispatchEvent("wheel", { deltaY: -100 });
  await page.getByRole("button", { name: "Jump to latest" }).waitFor();
  await page.getByRole("button", { name: "Send query" }).click();
  const message = page.locator(".user-msg .aura-ai-page-text").getByText("How should I store it?", { exact: true });
  await message.waitFor({ state: "visible" });
  assert.equal(await message.evaluate(element => getComputedStyle(element).color), "rgb(0, 0, 0)");
}

async function checkStorefront(width, height) {
  const context = await browser.newContext({
    viewport: { width, height },
    reducedMotion: "reduce",
    serviceWorkers: "block"
  });
  try {
    await context.route("**/*", route => {
      if (new URL(route.request().url()).origin === origin) return route.continue();
      return route.abort();
    });

    const page = await context.newPage();
    const pageErrors = [];
    page.on("pageerror", error => pageErrors.push(error.message));

    await page.goto(origin);
    await page.locator(".hero").first().waitFor({ state: "visible" });
    if (width < 600) {
      const menu = page.getByRole("button", { name: "Menu", exact: true });
      await menu.click();
      const drawer = page.getByRole("dialog", { name: "Store navigation" });
      await drawer.waitFor({ state: "visible" });
      await page.keyboard.press("Escape");
      await drawer.waitFor({ state: "hidden" });
      assert.equal(await menu.evaluate(element => element === document.activeElement), true);
    }

    await checkFloatingAssistant(page);
    await page.goto(origin + "/shop");
    await page.getByRole("heading", { name: "Shop Catalog", exact: true }).waitFor();
    await page.getByRole("heading", { name: productName, exact: true }).first().waitFor();

    const visibleShopLink = page.locator('a[href="/product/performance-fixture"]').filter({ visible: true }).first();
    await visibleShopLink.click();
    await page.getByRole("heading", { level: 1, name: productName, exact: true }).waitFor();
    await page.getByRole("button", { name: "Add to Cart", exact: true }).filter({ visible: true }).first().click();

    await page.goto(origin + "/cart");
    await page.getByRole("heading", { name: /Shopping Bag/ }).waitFor();
    await page.getByRole("heading", { name: productName, exact: true }).first().waitFor();

    await page.reload();
    await page.getByRole("heading", { name: productName, exact: true }).first().waitFor();
    await checkFullPageAssistant(page);
    assert.deepEqual(pageErrors, [], `Unhandled browser errors at ${width}px`);
    console.log(`Storefront smoke checks passed at ${width}×${height}`);
  } finally {
    await context.close();
  }
}

try {
  await checkStorefront(390, 844);
  await checkStorefront(1440, 900);
} finally {
  await browser.close();
}
