import type { Tool } from "@anthropic-ai/sdk/resources/messages";

export const DROPBOX_TOOLS: Tool[] = [
  {
    name: "list_files",
    description:
      "List files and folders in a Dropbox directory. Use path='' for root.",
    input_schema: {
      type: "object" as const,
      properties: {
        path: {
          type: "string",
          description:
            "The Dropbox folder path to list. Use empty string for root.",
        },
      },
      required: ["path"],
    },
  },
  {
    name: "read_file",
    description:
      "Read the contents of a text file from Dropbox. Returns the file content as text. Works with txt, md, csv, json, xml, html, css, js, ts, py, and other text files.",
    input_schema: {
      type: "object" as const,
      properties: {
        path: {
          type: "string",
          description: "The full Dropbox path to the file (e.g. /folder/file.txt)",
        },
      },
      required: ["path"],
    },
  },
  {
    name: "edit_file",
    description:
      "Edit a file on Dropbox. This will automatically create a version snapshot before applying changes. Provide the FULL new content of the file. Use this for creating new files or overwriting existing ones.",
    input_schema: {
      type: "object" as const,
      properties: {
        path: {
          type: "string",
          description: "The full Dropbox path for the file (e.g. /folder/file.txt)",
        },
        content: {
          type: "string",
          description: "The complete new content of the file",
        },
        change_summary: {
          type: "string",
          description:
            "A short human-readable summary of what was changed and why (e.g. 'Updated Q3 sales figures in row 15')",
        },
      },
      required: ["path", "content", "change_summary"],
    },
  },
  {
    name: "get_version_history",
    description:
      "Get the version history of a file, showing all past edits, who made them, when, and why.",
    input_schema: {
      type: "object" as const,
      properties: {
        path: {
          type: "string",
          description: "The full Dropbox path to the file",
        },
      },
      required: ["path"],
    },
  },
  {
    name: "revert_file",
    description:
      "Revert a file to a previous version. This restores the file content from a snapshot and creates a new version entry.",
    input_schema: {
      type: "object" as const,
      properties: {
        version_id: {
          type: "string",
          description: "The UUID of the version to revert to",
        },
      },
      required: ["version_id"],
    },
  },
];
