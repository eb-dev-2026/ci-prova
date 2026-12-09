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

test("no match on a movie only one of them likes", async ({ browser }) => {
  const host = await (await browser.newContext()).newPage();
  const guest = await (await browser.newContext()).newPage();

  await host.goto("/");
  await host.getByRole("button", { name: "Create New Room" }).click();
  await expect(host.getByText("Waiting for your partner")).toBeVisible();
  const code = host.url().split("/").pop()!;

  await guest.goto("/");
  await guest.getByPlaceholder("4-digit room code").fill(code);
  await guest.getByRole("button", { name: "Join Room" }).click();

  const first = await host.getByRole("heading", { level: 2 }).last().innerText();
  await host.getByRole("button", { name: "Like" }).click();
  await guest.getByRole("button", { name: "Pass" }).click();
  await expect(host.getByRole("heading", { name: first })).toBeHidden();
  await expect(guest.getByRole("heading", { name: first })).toBeHidden();

  await host.getByRole("button", { name: "Like" }).click();
  await guest.getByRole("button", { name: "Like" }).click();

  await expect(host.getByText("You both picked")).toBeVisible();
  await expect(host.getByText("You both picked")).not.toContainText(first);
});

test("a friend can join from the shared link", async ({ browser }) => {
  const host = await (await browser.newContext()).newPage();
  const guest = await (await browser.newContext()).newPage();

  await host.goto("/");
  await host.getByRole("button", { name: "Create New Room" }).click();
  await expect(host.getByText("Waiting for your partner")).toBeVisible();
  const code = host.url().split("/").pop()!;

  await guest.goto("/room/" + code);

  await expect(guest.getByText("Room: " + code)).toBeVisible();
  await expect(host.getByText("Room: " + code)).toBeVisible();
});
