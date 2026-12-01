import { randomUUID } from "node:crypto";
import { expect, test, type Page } from "@playwright/test";

// Real backend and database (see playwright.config.ts). Each test makes its own Super Admin and project.

const LAST_OWNER = "A project needs at least one Owner. Make someone else an Owner first.";

/** Signs a new Super Admin in, then makes a project they own themselves (so they are a real member). */
async function signInWithOwnProject(page: Page) {
  const email = `e2e-${randomUUID()}@example.com`;
  const login = await page.request.post("/api/test/login", { data: { email, isSuperAdmin: true } });
  expect(login.status()).toBe(200);
  const me = await login.json();
  const name = `E2E ${randomUUID().slice(0, 8)}`;
  const created = await page.request.post("/api/projects", { data: { name, ownerId: me.id } });
  expect(created.status()).toBe(201);
  const project = await created.json();
  return { me, project };
}

test("@real the only Owner sees the server's last-Owner message when demoting themselves", async ({ page }) => {
  const { me, project } = await signInWithOwnProject(page);
  await page.goto(`/projects/${project.id}/members`);

  await expect(page.getByRole("heading", { level: 1, name: "Members" })).toBeVisible();
  const row = page.getByRole("row").filter({ hasText: me.email });
  await expect(row.getByRole("button", { name: "Leave" })).toBeVisible();

  await row.getByRole("combobox", { name: /^Role for / }).selectOption("MEMBER");
  await expect(page.getByText(LAST_OWNER)).toBeVisible();
  await expect(row.getByRole("combobox", { name: /^Role for / })).toHaveValue("OWNER");
});

test("@real the People screen lists the Super Admin among everyone", async ({ page }) => {
  const { me } = await signInWithOwnProject(page);
  await page.goto("/people");

  const everyone = page.getByRole("table", { name: "Everyone" });
  const row = everyone.getByRole("row").filter({ hasText: me.email });
  await expect(row).toContainText("Super Admin");
  await expect(row).toContainText("Active");
});

// Mocked: runs at every width of the config, with no backend.
const PROJECT_ID = "00000000-0000-4000-8000-0000000000aa";
const ME = {
  id: "6f1c2f9e-5b0e-4f3a-9a53-3f0c2d9d1a11",
  email: "lan@example.com",
  name: "Lan Nguyen",
  avatarUrl: null,
  isSuperAdmin: false,
};
const mockMember = (userId: string, name: string, role: string) => ({
  userId,
  name,
  email: `${name.split(" ")[0]!.toLowerCase()}@example.com`,
  avatarUrl: null,
  role,
});

async function openMockedMembers(page: Page) {
  await page.route("**/health", (r) => r.fulfill({ json: { ok: true } }));
  await page.route("**/api/me", (r) => r.fulfill({ json: ME }));
  await page.route("**/api/projects", (r) =>
    r.fulfill({
      json: {
        projects: [
          {
            id: PROJECT_ID,
            name: "Product launch",
            archivedAt: null,
            createdAt: "2026-11-01T00:00:00.000Z",
            role: "OWNER",
            boardCount: 1,
            memberCount: 4,
            members: [],
            openCardCount: 0,
            overdueCardCount: 0,
          },
        ],
      },
    }),
  );
  await page.route(`**/api/projects/${PROJECT_ID}/members`, (r) =>
    r.fulfill({
      json: {
        members: [
          mockMember(ME.id, ME.name, "OWNER"),
          mockMember("00000000-0000-4000-8000-000000000005", "Tuan Vo", "OWNER"),
          mockMember("00000000-0000-4000-8000-000000000003", "Minh Pham", "MEMBER"),
          mockMember("00000000-0000-4000-8000-000000000004", "Hoa Le", "OBSERVER"),
        ],
      },
    }),
  );
  await page.goto(`/projects/${PROJECT_ID}/members`);
}

test("the Members screen fits the width, with 44px controls on touch sizes", async ({ page }, testInfo) => {
  await openMockedMembers(page);
  await expect(page.getByRole("heading", { level: 1, name: "Members" })).toBeVisible();
  const remove = page.getByRole("button", { name: "Remove Minh Pham" });
  await remove.scrollIntoViewIfNeeded();
  const box = await remove.boundingBox();
  const width = page.viewportSize()!.width;
  expect(box!.height).toBeGreaterThanOrEqual(width < 900 ? 44 : 28);
  // The table scrolls inside its box; the page itself never scrolls sideways.
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  // Compare by eye with the Design canvas.
  await page.screenshot({ path: testInfo.outputPath(`members-${width}.png`), fullPage: true });
});
