import { test, expect } from "@playwright/test";
import { sql, newUser, createRoom, like, cuttable, matchModal } from "./helpers";

async function pair(browser: any) {
  const host = await newUser(browser);
  const code = await createRoom(host);
  await host.waitForTimeout(2000);
  const guest = await newUser(browser);
  const net = await cuttable(guest);
  await guest.goto(`/room/${code}`);
  await expect(like(guest)).toBeVisible();
  await expect(like(host)).toBeVisible();
  await guest.waitForTimeout(1500);
  return { host, guest, net, code };
}
const swipes = (code: string) =>
  sql(`select count(*) from swipes s join rooms r on r.id = s.room_id where r.code = '${code}'`);

test("normal match still shows once on both sides", async ({ browser }) => {
  const { host, guest } = await pair(browser);
  await like(guest).click();
  await host.waitForTimeout(1000);
  await like(host).click();
  await expect(matchModal(host)).toBeVisible();
  await expect(matchModal(guest)).toBeVisible();
  await guest.getByRole("button", { name: "Keep Swiping" }).click();
  await expect(matchModal(guest)).toBeHidden();
  await guest.waitForTimeout(2000);
  await expect(matchModal(guest)).toBeHidden();
});

test("a match made while disconnected shows after reconnect, and only once", async ({ browser }) => {
  const { host, guest, net, code } = await pair(browser);
  await like(guest).click();
  await expect.poll(() => swipes(code)).toBe("1");
  net.cut();
  await like(host).click();
  await expect(matchModal(host)).toBeVisible();
  await guest.waitForTimeout(3000);
  await expect(matchModal(guest)).toBeHidden();
  net.restore();
  await expect(matchModal(guest)).toBeVisible({ timeout: 30000 });
  await guest.getByRole("button", { name: "Keep Swiping" }).click();
  await expect(matchModal(guest)).toBeHidden();
  await guest.reload();
  await expect(like(guest)).toBeVisible();
  await guest.waitForTimeout(3000);
  await expect(matchModal(guest)).toBeHidden();
});

test("two missed matches are shown one after the other", async ({ browser }) => {
  const { host, guest, net, code } = await pair(browser);
  await like(guest).click();
  await expect.poll(() => swipes(code)).toBe("1");
  await like(guest).click();
  await expect.poll(() => swipes(code)).toBe("2");
  net.cut();
  await like(host).click();
  await expect(matchModal(host)).toBeVisible();
  await host.getByRole("button", { name: "Keep Swiping" }).click();
  await like(host).click();
  await expect(matchModal(host)).toBeVisible();
  net.restore();
  await expect(matchModal(guest)).toBeVisible({ timeout: 30000 });
  await guest.getByRole("button", { name: "Keep Swiping" }).click();
  await expect(matchModal(guest)).toBeVisible();
  await guest.getByRole("button", { name: "Keep Swiping" }).click();
  await expect(matchModal(guest)).toBeHidden();
});

test("a match made while the page was closed shows on the next visit", async ({ browser }) => {
  const { host, guest, code } = await pair(browser);
  await like(guest).click();
  await expect.poll(() => swipes(code)).toBe("1");
  await guest.goto("about:blank");
  await like(host).click();
  await expect(matchModal(host)).toBeVisible();
  await guest.goto(`/room/${code}`);
  await expect(matchModal(guest)).toBeVisible({ timeout: 15000 });
});
