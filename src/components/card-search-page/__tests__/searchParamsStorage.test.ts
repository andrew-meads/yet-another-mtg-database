import { describe, it, expect, beforeEach } from "vitest";
import {
  SEARCH_PAGE_STORAGE_KEY,
  SEARCH_PARAMS_STORAGE_KEY,
  SEARCH_SCROLL_STORAGE_KEY,
  storeSearchQuery
} from "@/components/card-search-page/searchParamsStorage";

beforeEach(() => window.localStorage.clear());

describe("storeSearchQuery", () => {
  it("stores the query, keeping the user's other search settings", () => {
    window.localStorage.setItem(
      SEARCH_PARAMS_STORAGE_KEY,
      JSON.stringify({ q: "old", order: "cmc", pageLen: 50 })
    );
    storeSearchQuery("set:abc");
    expect(JSON.parse(window.localStorage.getItem(SEARCH_PARAMS_STORAGE_KEY)!)).toMatchObject({
      q: "set:abc",
      order: "cmc",
      pageLen: 50
    });
  });

  it("sends the next visit to page 1, scrolled to the top", () => {
    window.sessionStorage.setItem(SEARCH_PAGE_STORAGE_KEY, "7");
    window.sessionStorage.setItem(SEARCH_SCROLL_STORAGE_KEY, JSON.stringify({ key: "x", top: 9 }));
    storeSearchQuery("set:abc");
    expect(window.sessionStorage.getItem(SEARCH_PAGE_STORAGE_KEY)).toBeNull();
    expect(window.sessionStorage.getItem(SEARCH_SCROLL_STORAGE_KEY)).toBeNull();
  });
});
