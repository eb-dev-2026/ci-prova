import { execSync } from "node:child_process";
import { expect, type Browser, type Page } from "@playwright/test";

export const sql = (q: string) =>
  execSync(`psql "${process.env.DB_URL}" -X -q -t -A -c "${q}"`).toString().trim();

export async function newUser(browser: Browser): Promise<Page> {
  const ctx = await browser.newContext();
  return ctx.newPage();
}

export async function createRoom(page: Page): Promise<string> {
  await page.goto("/");
  await page.getByRole("button", { name: "Create New Room" }).click();
  await page.waitForURL(/\/room\/\d{4}$/);
  await expect(page.getByText("Waiting for your partner...")).toBeVisible();
  return page.url().split("/").pop()!;
}

export const like = (page: Page) => page.getByRole("button", { name: "Like" });
export const userId = (page: Page) =>
  page.evaluate(() => {
    const k = Object.keys(localStorage).find((k) => k.endsWith("-auth-token"));
    return k ? JSON.parse(localStorage.getItem(k)!).user.id : localStorage.getItem("watchmatch_guest_id");
  });

// A realtime connection the test can cut and restore, like a dropped network.
export async function cuttable(page: Page) {
  const state = { blocked: false, open: [] as any[] };
  await page.routeWebSocket(/realtime/, (ws) => {
    if (state.blocked) {
      ws.close();
      return;
    }
    const server = ws.connectToServer();
    state.open.push([ws, server]);
  });
  return {
    cut() {
      state.blocked = true;
      for (const [ws, server] of state.open) {
        server.close();
        ws.close();
      }
      state.open = [];
    },
    restore() {
      state.blocked = false;
    },
  };
}

export const matchModal = (page: Page) => page.getByText("IT'S A MATCH!");
