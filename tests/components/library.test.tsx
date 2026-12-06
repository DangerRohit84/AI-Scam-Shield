// @vitest-environment jsdom

import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import AboutPage from "../../src/app/about/page";
import LibraryEntryPage from "../../src/app/library/[slug]/page";
import NotFound from "../../src/app/not-found";
import PreventionPage from "../../src/app/prevention/page";
import { LibrarySearch } from "../../src/components/library/LibrarySearch";
import { getLibraryEntry, libraryEntries } from "../../src/content/library/entries";
import {
  libraryEntriesSchema,
  type LibraryEntry,
} from "../../src/domain/schemas/content";

const CATEGORIES = [
  "phishing_message",
  "fraudulent_website",
  "fake_offer",
  "suspicious_email",
  "social_engineering",
] as const;

function firstEntry(): LibraryEntry {
  const entry = libraryEntries[0];
  if (entry === undefined) {
    throw new Error("expected at least one library entry");
  }
  return entry;
}

beforeEach(() => {
  vi.spyOn(Storage.prototype, "setItem");
  vi.spyOn(Storage.prototype, "getItem");
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe("prevention center content", () => {
  it("libraryContentHasAtLeast12EntriesAcrossAllFiveCategories", () => {
    const result = libraryEntriesSchema.safeParse(libraryEntries);
    expect(result.success).toBe(true);
    expect(libraryEntries.length).toBeGreaterThanOrEqual(12);

    const categories = new Set(libraryEntries.map((entry) => entry.category));
    for (const category of CATEGORIES) {
      expect(categories.has(category)).toBe(true);
    }

    const slugs = libraryEntries.map((entry) => entry.slug);
    expect(new Set(slugs).size).toBe(slugs.length);

    const serialized = JSON.stringify(libraryEntries);
    expect(serialized).not.toMatch(/<[a-z!/][^>]*>/i);

    const urls = serialized.match(/https?:\/\/[^\s"\\]+/gi) ?? [];
    expect(urls.length).toBeGreaterThan(0);
    for (const url of urls) {
      const hostname = new URL(url).hostname;
      expect(hostname === "example" || hostname.endsWith(".example")).toBe(true);
    }

    for (const entry of libraryEntries) {
      expect(entry.slug).toMatch(/^[a-z0-9]+(?:-[a-z0-9]+)*$/u);
      expect(entry.redFlags.length).toBeGreaterThanOrEqual(3);
      if (entry.example.url !== undefined) {
        expect(new URL(entry.example.url).hostname).toMatch(/\.example$/u);
      }
    }
  });

  it("librarySearchFiltersAndAnnouncesCountWithoutStorage", async () => {
    const user = userEvent.setup();
    render(<LibrarySearch entries={libraryEntries} />);

    const status = screen.getByRole("status");
    expect(status).toHaveTextContent(
      `Showing ${libraryEntries.length} of ${libraryEntries.length} entries.`,
    );

    const search = screen.getByRole("searchbox", { name: /search the library/i });
    await user.type(search, "otp");

    await waitFor(() => {
      expect(status).toHaveTextContent(
        new RegExp(`Showing [0-9]+ of ${libraryEntries.length} entries`, "u"),
      );
    });
    expect(status).not.toHaveTextContent(
      `Showing ${libraryEntries.length} of ${libraryEntries.length} entries.`,
    );

    const category = screen.getByRole("combobox", { name: /category/i });
    await user.selectOptions(category, "phishing_message");
    expect(screen.getByRole("status")).toHaveTextContent(/Showing [0-9]+ of/u);

    await user.clear(search);
    await user.type(search, "zzzznotfound");
    expect(screen.getByRole("status")).toHaveTextContent(
      `Showing 0 of ${libraryEntries.length} entries.`,
    );
    expect(
      screen.getByText(/no entries match that search/i),
    ).toBeInTheDocument();

    expect(Storage.prototype.setItem).not.toHaveBeenCalled();
    expect(Storage.prototype.getItem).not.toHaveBeenCalled();
    expect(document.cookie).toBe("");
  });

  it("libraryDetailReturns404ForUnknownSlug", async () => {
    const entry = firstEntry();
    render(
      await LibraryEntryPage({
        params: Promise.resolve({ slug: entry.slug }),
      }),
    );

    expect(
      screen.getByRole("heading", { level: 1, name: entry.title }),
    ).toBeInTheDocument();
    expect(screen.getByText(entry.summary)).toBeInTheDocument();
    expect(
      screen.getByRole("heading", { level: 2, name: "Red flags" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("heading", { level: 2, name: "What to do" }),
    ).toBeInTheDocument();
    expect(getLibraryEntry(entry.slug)).toEqual(entry);
    expect(getLibraryEntry("does-not-exist")).toBeUndefined();

    await expect(
      LibraryEntryPage({
        params: Promise.resolve({ slug: "does-not-exist" }),
      }),
    ).rejects.toMatchObject({
      digest: "NEXT_HTTP_ERROR_FALLBACK;404",
    });
  });

  it("preventionChecklistAndAboutCopyStateLimitations", async () => {
    const user = userEvent.setup();
    const prevention = render(<PreventionPage />);

    expect(
      screen.getByRole("heading", { level: 1, name: "Prevention center" }),
    ).toBeInTheDocument();

    const checkboxes = screen.getAllByRole("checkbox");
    expect(checkboxes.length).toBeGreaterThanOrEqual(5);
    expect(screen.getByRole("status")).toHaveTextContent(
      `0 of ${checkboxes.length} steps marked done.`,
    );

    const first = checkboxes[0];
    if (first === undefined) {
      throw new Error("expected a checklist item");
    }
    await user.click(first);
    expect(first).toBeChecked();
    expect(screen.getByRole("status")).toHaveTextContent(
      `1 of ${checkboxes.length} steps marked done.`,
    );

    const second = checkboxes[1];
    if (second === undefined) {
      throw new Error("expected a second checklist item");
    }
    second.focus();
    await user.keyboard(" ");
    expect(second).toBeChecked();
    expect(screen.getByRole("status")).toHaveTextContent(
      `2 of ${checkboxes.length} steps marked done.`,
    );

    await user.click(screen.getByRole("button", { name: "Reset checklist" }));
    expect(screen.getByRole("status")).toHaveTextContent(
      `0 of ${checkboxes.length} steps marked done.`,
    );
    expect(Storage.prototype.setItem).not.toHaveBeenCalled();

    prevention.unmount();
    render(<AboutPage />);

    expect(
      screen.getByRole("heading", { level: 1, name: "About AI Scam Shield" }),
    ).toBeInTheDocument();
    expect(
      screen.getByText(/no accounts, cookies, or analytics/i),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("heading", { name: "AI wording is optional" }),
    ).toBeInTheDocument();
    expect(screen.getByText(/before you submit/i)).toBeInTheDocument();
    expect(screen.getByText(/served web app/i)).toBeInTheDocument();
    expect(screen.getByText(/no offline mode/i)).toBeInTheDocument();
    expect(screen.getByText(/English first/i)).toBeInTheDocument();
    expect(screen.getByText(/Hinglish support is limited/i)).toBeInTheDocument();
    expect(
      screen.getByRole("heading", { name: "Accessibility" }),
    ).toBeInTheDocument();
  });

  it("notFoundPageOffersRecoveryLinks", () => {
    render(<NotFound />);

    expect(
      screen.getByRole("heading", { level: 1, name: "Page not found" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("link", { name: /check a suspicious message/i }),
    ).toHaveAttribute("href", "/");
    expect(
      screen.getByRole("link", { name: /browse the library/i }),
    ).toHaveAttribute("href", "/library");
    expect(
      screen.getByRole("link", { name: /open prevention center/i }),
    ).toHaveAttribute("href", "/prevention");
  });
});
