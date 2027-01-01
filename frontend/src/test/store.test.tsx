import { act, renderHook } from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { StoreProvider, useStore } from "@/lib/store";

const wrapper = ({ children }: { children: ReactNode }) => (
  <StoreProvider>{children}</StoreProvider>
);

describe("StoreProvider persistence", () => {
  beforeEach(() => {
    localStorage.clear();
    vi.stubGlobal(
      "fetch",
      vi.fn(() => Promise.reject(new Error("offline"))),
    );
  });

  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
    localStorage.clear();
  });

  it("strips extractedText from chapters when persisting to localStorage", () => {
    const { result } = renderHook(() => useStore(), { wrapper });

    act(() => {
      result.current.addBook({
        id: "large-book",
        title: "Large Book",
        chapters: [{ title: "Ch 1", start: 1, end: 10, extractedText: "huge text ".repeat(500) }],
        totalPages: 10,
        currentPage: 1,
        cover: 1,
        lastOpened: 1,
        fileName: "large.pdf",
        listen: { chapter: 0, position: 0 },
        backend: true,
      });
    });

    const saved = localStorage.getItem("book-warm-state-v1");
    expect(saved).not.toBeNull();
    expect(saved).not.toContain("huge text");
  });

  it("does not throw when localStorage.setItem raises QuotaExceededError", () => {
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new DOMException("Quota exceeded", "QuotaExceededError");
    });

    const { result } = renderHook(() => useStore(), { wrapper });

    expect(() => {
      act(() => {
        result.current.setTheme("dark");
      });
    }).not.toThrow();
    expect(result.current.theme).toBe("dark");
  });
});
