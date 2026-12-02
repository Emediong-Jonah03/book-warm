import { act, renderHook } from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { StoreProvider } from "@/lib/store";
import { NarrationProvider, useNarration } from "@/lib/narration";
import { SAMPLE_BOOKS } from "@/lib/books";

const book = SAMPLE_BOOKS[0]!;
const wrapper = ({ children }: { children: ReactNode }) => (
  <StoreProvider>
    <NarrationProvider>{children}</NarrationProvider>
  </StoreProvider>
);

describe("shared narration controller (demo playback)", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.stubGlobal(
      "fetch",
      vi.fn(() => Promise.reject(new Error("offline"))),
    );
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  const setup = async () => {
    const h = renderHook(() => useNarration(), { wrapper });
    await act(async () => {
      await h.result.current.start(book, 1, { at: 30 });
    });
    await act(async () => {
      vi.advanceTimersByTime(4000);
    });
    return h;
  };

  it("plays from the requested offset and advances with time", async () => {
    const { result } = await setup();
    expect(result.current.status).toBe("playing");
    expect(result.current.chapter).toBe(1);
    expect(result.current.position).toBeCloseTo(34, 0);
  });

  it("asking a question pauses the book and keeps it paused through answer audio", async () => {
    const { result } = await setup();
    const at = result.current.position;
    act(() => result.current.holdForQuestion());
    expect(result.current.status).toBe("paused");
    expect(result.current.held?.position).toBe(at);
    await act(async () => {
      await result.current.playAnswer("a1", book, 1, "A short answer about the chapter.");
    });
    expect(result.current.answer?.status).toBe("playing");
    await act(async () => {
      vi.advanceTimersByTime(20000);
    });
    expect(result.current.answer?.status).toBe("done");
    expect(result.current.status).toBe("paused");
    expect(result.current.position).toBe(at);
  });

  it("Continue Listening resumes at the exact saved offset and stops answer audio", async () => {
    const { result } = await setup();
    act(() => result.current.holdForQuestion());
    const at = result.current.held!.position;
    await act(async () => {
      await result.current.playAnswer("a1", book, 1, "Answer text");
    });
    await act(async () => {
      await result.current.continueListening();
    });
    expect(result.current.answer?.status).toBe("done");
    expect(result.current.held).toBeNull();
    expect(result.current.status).toBe("playing");
    expect(result.current.position).toBe(at);
  });

  it("playing answer audio while the book plays pauses the book first", async () => {
    const { result } = await setup();
    await act(async () => {
      await result.current.playAnswer("a1", book, 1, "Answer");
    });
    expect(result.current.status).toBe("paused");
    expect(result.current.held).not.toBeNull();
  });

  it("speed changes how fast position advances", async () => {
    const { result } = await setup();
    act(() => result.current.setRate(2));
    const before = result.current.position;
    await act(async () => {
      vi.advanceTimersByTime(2000);
    });
    expect(result.current.position - before).toBeCloseTo(4, 0);
  });
});
