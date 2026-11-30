import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes } from "react-router";
import { afterEach, describe, expect, it, vi } from "vitest";
import { SidebarContent } from "../Sidebar";

const ME = {
  id: "6f1c2f9e-5b0e-4f3a-9a53-3f0c2d9d1a11",
  email: "a@example.com",
  name: "Quang Tran",
  avatarUrl: null,
  isSuperAdmin: true,
};
const project = (id: string, name: string, archivedAt: string | null = null) => ({
  id,
  name,
  archivedAt,
  createdAt: "2026-11-20T10:00:00.000Z",
  role: "SUPER_ADMIN",
  boardCount: 1,
  memberCount: 0,
  members: [],
  openCardCount: 0,
  overdueCardCount: 0,
});
const LAUNCH = "8b1c2f9e-5b0e-4f3a-9a53-3f0c2d9d1a33";
const SITE = "9c1c2f9e-5b0e-4f3a-9a53-3f0c2d9d1a44";

function renderAt(path: string, projects: () => Promise<Response>) {
  vi.stubGlobal(
    "fetch",
    vi.fn((url: string) =>
      url.endsWith("/api/me")
        ? Promise.resolve(Response.json(ME))
        : url.endsWith("/api/projects")
          ? projects()
          : Promise.resolve(new Response(null, { status: 404 })),
    ),
  );
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <MemoryRouter initialEntries={[path]}>
        <SidebarContent />
        <Routes>
          <Route path="/projects/:projectId" element={<p>Project page</p>} />
          <Route path="*" element={null} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

afterEach(() => vi.unstubAllGlobals());

describe("Sidebar project list", () => {
  it("shows a loading state first", () => {
    renderAt("/projects", () => new Promise(() => {}));
    expect(screen.getByRole("status", { name: "Loading projects" })).toBeInTheDocument();
  });

  it("lists the active projects and leaves out archived ones", async () => {
    renderAt("/projects", () =>
      Promise.resolve(
        Response.json({
          projects: [project(LAUNCH, "Launch"), project(SITE, "Site", "2026-11-21T10:00:00.000Z")],
        }),
      ),
    );
    const nav = await screen.findByRole("navigation", { name: "Your projects" });
    expect(await within(nav).findByRole("link", { name: /Launch/ })).toHaveAttribute("href", `/projects/${LAUNCH}`);
    expect(within(nav).queryByRole("link", { name: /Site/ })).not.toBeInTheDocument();
  });

  it("highlights the open project and opens another on click", async () => {
    renderAt(`/projects/${LAUNCH}`, () =>
      Promise.resolve(Response.json({ projects: [project(LAUNCH, "Launch"), project(SITE, "Site")] })),
    );
    const open = await screen.findByRole("link", { name: /Launch/ });
    expect(open).toHaveAttribute("aria-current", "page");
    const other = screen.getByRole("link", { name: /Site/ });
    expect(other).not.toHaveAttribute("aria-current");
    await userEvent.click(other);
    expect(await screen.findByRole("link", { name: /Site/ })).toHaveAttribute("aria-current", "page");
  });

  it("says so when there is no project", async () => {
    renderAt("/projects", () => Promise.resolve(Response.json({ projects: [] })));
    expect(await screen.findByText("No projects yet")).toBeInTheDocument();
  });

  it("shows an error with a retry when the list cannot be loaded", async () => {
    renderAt("/projects", () => Promise.resolve(new Response(null, { status: 500 })));
    expect(await screen.findByRole("alert")).toHaveTextContent("We could not load your projects.");
    expect(screen.getByRole("button", { name: "Try again" })).toBeInTheDocument();
  });

  it("marks only the open project as current, not the Projects item", async () => {
    renderAt(`/projects/${LAUNCH}`, () => Promise.resolve(Response.json({ projects: [project(LAUNCH, "Launch")] })));
    await screen.findByRole("link", { name: /Launch/ });
    expect(screen.getByRole("link", { name: "Projects" })).not.toHaveAttribute("aria-current");
  });

  it("filters a long list, keeping the heading and the Sign out button", async () => {
    const many = Array.from({ length: 30 }, (_, n) =>
      project(`00000000-0000-4000-8000-${String(n).padStart(12, "0")}`, `Project ${n}`),
    );
    renderAt("/projects", () => Promise.resolve(Response.json({ projects: many })));
    const filter = await screen.findByRole("searchbox", { name: "Filter projects" });
    expect(screen.getByRole("button", { name: /Sign out/ })).toBeInTheDocument();
    await userEvent.type(filter, "project 29");
    const nav = screen.getByRole("navigation", { name: "Your projects" });
    expect(within(nav).getAllByRole("link")).toHaveLength(1);
    await userEvent.clear(filter);
    await userEvent.type(filter, "zzz");
    expect(within(nav).getByText("No project matches")).toBeInTheDocument();
  });

  it("shows no filter for a short list", async () => {
    renderAt("/projects", () => Promise.resolve(Response.json({ projects: [project(LAUNCH, "Launch")] })));
    await screen.findByRole("link", { name: /Launch/ });
    expect(screen.queryByRole("searchbox")).not.toBeInTheDocument();
  });
  it("tells rows with the same name apart by owner and month, and only those", async () => {
    const by = (name: string, createdAt: string) => ({
      members: [{ id: ME.id, name, avatarUrl: null }],
      createdAt,
    });
    renderAt("/projects", () =>
      Promise.resolve(
        Response.json({
          projects: [
            { ...project(LAUNCH, "Launch"), ...by("Lan Nguyen", "2026-03-05T10:00:00.000Z") },
            { ...project(SITE, "launch "), ...by("Quang Tran", "2026-11-05T10:00:00.000Z") },
            project("a1c1c2f9-5b0e-4f3a-9a53-3f0c2d9d1a55", "Brand"),
          ],
        }),
      ),
    );
    const nav = await screen.findByRole("navigation", { name: "Your projects" });
    expect(await within(nav).findByText("Lan Nguyen · Mar 2026")).toBeInTheDocument();
    expect(within(nav).getByText("Quang Tran · Nov 2026")).toBeInTheDocument();
    expect(within(nav).getAllByText(/ · /)).toHaveLength(2);
    expect(within(nav).getByRole("link", { name: "Brand" })).toBeInTheDocument();
  });

  it("gives two projects with the same name different ids in their links", async () => {
    renderAt("/projects", () =>
      Promise.resolve(Response.json({ projects: [project(LAUNCH, "Launch"), project(SITE, "Launch")] })),
    );
    const links = await screen.findAllByRole("link", { name: /Launch/ });
    expect(links.map((link) => link.getAttribute("href"))).toEqual([`/projects/${LAUNCH}`, `/projects/${SITE}`]);
  });
});
