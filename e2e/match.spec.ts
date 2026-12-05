import { test, expect } from "@playwright/test";

test("two people match on the same movie", async ({ browser }) => {
  const host = await (await browser.newContext()).newPage();
  const guest = await (await browser.newContext()).newPage();

  await host.goto("/");
  await host.getByRole("button", { name: "Create New Room" }).click();
  await expect(host.getByText("Waiting for your partner")).toBeVisible();
  const code = host.url().split("/").pop()!;

  await guest.goto("/");
  await guest.getByPlaceholder("4-digit room code").fill(code);
  await guest.getByRole("button", { name: "Join Room" }).click();

  await host.getByRole("button", { name: "Like" }).click();
  await guest.getByRole("button", { name: "Like" }).click();

  await expect(guest.getByText("IT'S A MATCH!")).toBeVisible();
  await expect(host.getByText("IT'S A MATCH!")).toBeVisible();
});
