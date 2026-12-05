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
  page.evaluate(() => localStorage.getItem("watchmatch_guest_id"));
