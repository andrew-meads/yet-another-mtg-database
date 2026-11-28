import { describe, it, expect } from "vitest";
import {
  MAX_FOLDER_DEPTH,
  MAX_FOLDER_NAME_LENGTH,
  buildFolderTree,
  effectiveFolder,
  folderKey,
  folderPathSchema,
  formatFolderPath,
  listFolderPaths,
  sameFolder
} from "@/lib/folders";

describe("effectiveFolder / folderKey / sameFolder", () => {
  it("treats an absent or null folder as the root", () => {
    expect(effectiveFolder(undefined)).toEqual([]);
    expect(effectiveFolder(null)).toEqual([]);
    expect(effectiveFolder(["A"])).toEqual(["A"]);
    expect(sameFolder(undefined, [])).toBe(true);
    expect(sameFolder(null, undefined)).toBe(true);
  });

  it("keys paths unambiguously, even when names contain separators", () => {
    expect(folderKey(["A / B"])).not.toBe(folderKey(["A", "B"]));
    expect(sameFolder(["A", "B"], ["A", "B"])).toBe(true);
    expect(sameFolder(["A", "B"], ["A"])).toBe(false);
  });
});

describe("formatFolderPath", () => {
  it("joins names and labels the root", () => {
    expect(formatFolderPath(["Commander", "Retired"])).toBe("Commander / Retired");
    expect(formatFolderPath(undefined)).toBe("No folder");
    expect(formatFolderPath([])).toBe("No folder");
  });
});

describe("folderPathSchema", () => {
  it("trims names and accepts null / [] as the root", () => {
    expect(folderPathSchema.parse(["  Commander ", "Old"])).toEqual(["Commander", "Old"]);
    expect(folderPathSchema.parse(null)).toBeNull();
    expect(folderPathSchema.parse([])).toEqual([]);
  });

  it("rejects blank or overlong names, excessive depth, and non-arrays", () => {
    expect(folderPathSchema.safeParse(["  "]).success).toBe(false);
    expect(folderPathSchema.safeParse(["x".repeat(MAX_FOLDER_NAME_LENGTH + 1)]).success).toBe(
      false
    );
    expect(
      folderPathSchema.safeParse(Array.from({ length: MAX_FOLDER_DEPTH + 1 }, (_, i) => `f${i}`))
        .success
    ).toBe(false);
    expect(folderPathSchema.safeParse("Commander").success).toBe(false);
    expect(folderPathSchema.safeParse([1]).success).toBe(false);
  });
});

describe("listFolderPaths", () => {
  it("lists every folder (ancestors included) once, parents before children, alphabetically", () => {
    const paths = listFolderPaths([
      { folder: ["Commander", "Retired"] },
      { folder: ["cube"] },
      { folder: undefined },
      { folder: ["Commander"] },
      { folder: ["Archive", "2024", "Q1"] },
      { folder: ["Commander", "Active"] }
    ]);
    expect(paths).toEqual([
      ["Archive"],
      ["Archive", "2024"],
      ["Archive", "2024", "Q1"],
      ["Commander"],
      ["Commander", "Active"],
      ["Commander", "Retired"],
      ["cube"]
    ]);
  });

  it("is empty when everything is at the root", () => {
    expect(listFolderPaths([{}, { folder: [] }])).toEqual([]);
  });
});

describe("buildFolderTree", () => {
  const entities = [
    { id: "root-1" },
    { id: "cmd-1", folder: ["Commander"] },
    { id: "old-1", folder: ["Commander", "Retired"] },
    { id: "cube-1", folder: ["Cube"] },
    { id: "cmd-2", folder: ["Commander"] },
    { id: "root-2", folder: [] }
  ];

  it("files entities under nested folders, keeping input order within a folder", () => {
    const tree = buildFolderTree(entities);

    expect(tree.path).toEqual([]);
    expect(tree.entities.map((e) => e.id)).toEqual(["root-1", "root-2"]);
    expect(tree.folders.map((f) => f.name)).toEqual(["Commander", "Cube"]);

    const commander = tree.folders[0];
    expect(commander.path).toEqual(["Commander"]);
    expect(commander.entities.map((e) => e.id)).toEqual(["cmd-1", "cmd-2"]);
    expect(commander.folders.map((f) => f.path)).toEqual([["Commander", "Retired"]]);
    expect(commander.folders[0].entities.map((e) => e.id)).toEqual(["old-1"]);
  });

  it("counts entities in each folder including its subfolders", () => {
    const tree = buildFolderTree(entities);
    expect(tree.totalCount).toBe(6);
    expect(tree.folders[0].totalCount).toBe(3);
    expect(tree.folders[0].folders[0].totalCount).toBe(1);
    expect(tree.folders[1].totalCount).toBe(1);
  });

  it("creates intermediate folders that hold only subfolders", () => {
    const tree = buildFolderTree([{ folder: ["A", "B", "C"] }]);
    expect(tree.entities).toEqual([]);
    expect(tree.folders[0].entities).toEqual([]);
    expect(tree.folders[0].folders[0].folders[0].entities).toHaveLength(1);
  });
});
