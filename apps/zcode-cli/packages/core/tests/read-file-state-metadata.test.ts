import { describe, expect, it } from "vitest";
import {
  READ_FILE_STATE_METADATA_SCHEMA_VERSION,
  createReadFileStateMetadataFromEntry,
  parseReadFileStateMetadata,
  type PersistedReadFileStateTool,
} from "../src/tool/read-file-state-metadata.js";
import type { ReadFileStateEntry } from "../src/tool/types.js";

const FILE = "/tmp/zcode-read-state-metadata/src/file.ts";
const BODY = "export const answer = 42;\nconst detail = 'a long file body';\n";

function entry(overrides: Partial<ReadFileStateEntry> = {}): ReadFileStateEntry {
  return {
    path: FILE,
    content: BODY,
    offset: undefined,
    limit: undefined,
    isPartialView: false,
    readAt: new Date(1_700_000_000_000),
    sourceTool: "Edit",
    revisionId: "rev-1",
    mtimeMs: 1_700_000_000_100,
    sizeBytes: Buffer.byteLength(BODY, "utf8"),
    ...overrides,
  };
}

describe("persisted readFileState metadata", () => {
  it("keeps the full content for Read entries", () => {
    const metadata = createReadFileStateMetadataFromEntry({
      completedAt: new Date(1_700_000_000_200),
      entry: entry({ sourceTool: "Read" }),
      toolName: "Read",
    });

    expect(metadata).toEqual({
      schemaVersion: READ_FILE_STATE_METADATA_SCHEMA_VERSION,
      tool: "Read",
      path: FILE,
      content: BODY,
      isPartialView: false,
      readAtMs: 1_700_000_000_200,
      revisionId: "rev-1",
      mtimeMs: 1_700_000_000_100,
      sizeBytes: Buffer.byteLength(BODY, "utf8"),
    });
  });

  it.each([
    "Write",
    "Edit",
    "CreateWorkflow",
    "AmendWorkflow",
    "FillWorkflowHole",
  ] satisfies PersistedReadFileStateTool[])(
    "omits the full content for %s entries while keeping freshness metadata",
    (toolName) => {
      const metadata = createReadFileStateMetadataFromEntry({
        completedAt: new Date(1_700_000_000_200),
        entry: entry({ sourceTool: toolName }),
        toolName,
      });

      expect(metadata).toEqual({
        schemaVersion: READ_FILE_STATE_METADATA_SCHEMA_VERSION,
        tool: toolName,
        path: FILE,
        content: "",
        contentOmitted: true,
        isPartialView: false,
        readAtMs: 1_700_000_000_200,
        revisionId: "rev-1",
        mtimeMs: 1_700_000_000_100,
        sizeBytes: Buffer.byteLength(BODY, "utf8"),
      });
      expect(JSON.stringify(metadata)).not.toContain("answer = 42");
    },
  );

  it("keeps range view fields when omitting the content", () => {
    const metadata = createReadFileStateMetadataFromEntry({
      completedAt: new Date(2),
      entry: entry({ sourceTool: "Edit", offset: 10, limit: 20, isPartialView: true }),
      toolName: "Edit",
    });

    expect(metadata).toMatchObject({
      content: "",
      contentOmitted: true,
      offset: 10,
      limit: 20,
      isPartialView: true,
    });
  });

  it("does not persist entries without complete freshness metadata", () => {
    for (const overrides of [
      { revisionId: undefined },
      { mtimeMs: undefined },
      { sizeBytes: undefined },
    ]) {
      expect(
        createReadFileStateMetadataFromEntry({
          completedAt: new Date(2),
          entry: entry(overrides),
          toolName: "Edit",
        }),
      ).toBeUndefined();
    }
    expect(
      createReadFileStateMetadataFromEntry({
        completedAt: new Date(2),
        toolName: "Read",
      }),
    ).toBeUndefined();
  });

  it("round-trips content-omitted metadata through the parser", () => {
    const persisted = createReadFileStateMetadataFromEntry({
      completedAt: new Date(2),
      entry: entry({ sourceTool: "Write" }),
      toolName: "Write",
    });

    expect(parseReadFileStateMetadata({ readFileState: persisted, schemaVersion: 1 })).toEqual(
      persisted,
    );
  });

  it("still parses legacy entries that carry the full content", () => {
    const legacy = {
      schemaVersion: READ_FILE_STATE_METADATA_SCHEMA_VERSION,
      tool: "Edit",
      path: FILE,
      content: BODY,
      isPartialView: false,
      readAtMs: 2,
      revisionId: "rev-1",
      mtimeMs: 1,
      sizeBytes: Buffer.byteLength(BODY, "utf8"),
    };

    const parsed = parseReadFileStateMetadata({ readFileState: legacy, schemaVersion: 1 });

    expect(parsed).toEqual(legacy);
    expect(parsed).not.toHaveProperty("contentOmitted");
  });
});
