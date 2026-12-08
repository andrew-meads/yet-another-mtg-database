import { describe, it, expect } from "vitest";
import React, { useRef } from "react";
import { render, fireEvent } from "@testing-library/react";
import { usePersistentScroll } from "@/hooks/usePersistentScroll";

const KEY = "test-scroll";

function Scroller({
  storageKey = KEY,
  ready = true,
  resetKey
}: {
  storageKey?: string;
  ready?: boolean;
  resetKey?: string;
}) {
  const ref = useRef<HTMLDivElement>(null);
  usePersistentScroll(ref, { storageKey, ready, resetKey });
  return <div ref={ref} data-testid="scroller" />;
}

function scrollTo(el: HTMLElement, top: number) {
  el.scrollTop = top;
  fireEvent.scroll(el);
}

function saved() {
  return JSON.parse(window.sessionStorage.getItem(KEY) ?? "null");
}

describe("usePersistentScroll", () => {
  it("saves the position as the user scrolls", () => {
    const { getByTestId } = render(<Scroller resetKey="page-1" />);
    scrollTo(getByTestId("scroller"), 340);
    expect(saved()).toEqual({ key: "page-1", top: 340 });
  });

  it("restores the saved position when shown again", () => {
    const first = render(<Scroller resetKey="page-2" />);
    scrollTo(first.getByTestId("scroller"), 500);
    first.unmount();

    const { getByTestId } = render(<Scroller resetKey="page-2" />);
    expect(getByTestId("scroller").scrollTop).toBe(500);
  });

  it("restores without a resetKey too", () => {
    const first = render(<Scroller />);
    scrollTo(first.getByTestId("scroller"), 120);
    first.unmount();

    const { getByTestId } = render(<Scroller />);
    expect(getByTestId("scroller").scrollTop).toBe(120);
  });

  it("waits for the content to be ready before restoring", () => {
    window.sessionStorage.setItem(KEY, JSON.stringify({ key: null, top: 250 }));
    const { getByTestId, rerender } = render(<Scroller ready={false} />);
    const el = getByTestId("scroller");
    expect(el.scrollTop).toBe(0);

    // A clamping scroll event while loading must not overwrite the saved position.
    fireEvent.scroll(el);
    expect(saved()).toEqual({ key: null, top: 250 });

    rerender(<Scroller ready />);
    expect(el.scrollTop).toBe(250);
  });

  it("does not restore a position saved for different results", () => {
    window.sessionStorage.setItem(KEY, JSON.stringify({ key: "page-1", top: 400 }));
    const { getByTestId } = render(<Scroller resetKey="page-2" />);
    expect(getByTestId("scroller").scrollTop).toBe(0);
  });

  it("scrolls back to the top when the resetKey changes", () => {
    const { getByTestId, rerender } = render(<Scroller resetKey="page-1" />);
    const el = getByTestId("scroller");
    scrollTo(el, 600);

    rerender(<Scroller resetKey="page-2" />);
    expect(el.scrollTop).toBe(0);
    expect(saved()).toEqual({ key: "page-2", top: 0 });

    scrollTo(el, 80);
    expect(saved()).toEqual({ key: "page-2", top: 80 });
  });

  it("still resets to the top without a storageKey", () => {
    const { getByTestId, rerender } = render(<Scroller storageKey="" resetKey="a" />);
    const el = getByTestId("scroller");
    el.scrollTop = 300;
    rerender(<Scroller storageKey="" resetKey="b" />);
    expect(el.scrollTop).toBe(0);
    expect(window.sessionStorage.length).toBe(0);
  });

  it("ignores a corrupt saved value", () => {
    window.sessionStorage.setItem(KEY, "not json");
    const { getByTestId } = render(<Scroller />);
    expect(getByTestId("scroller").scrollTop).toBe(0);
  });
});
