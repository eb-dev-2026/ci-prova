import { expect, type Browser } from "@playwright/test";

export async function openRoom(browser: Browser) {
  const host = await (await browser.newContext()).newPage();
  const guest = await (await browser.newContext()).newPage();

  await host.goto("/");
  const live = host.waitForEvent("websocket").then((ws) =>
    ws.waitForEvent("framereceived", (f) => /room-status.*Subscribed/.test(String(f.payload)))
  );
  await host.getByRole("button", { name: "Create New Room" }).click();
  await expect(host.getByText("Waiting for your partner")).toBeVisible();
  const code = host.url().split("/").pop()!;
  await live;

  return { host, guest, code };
}