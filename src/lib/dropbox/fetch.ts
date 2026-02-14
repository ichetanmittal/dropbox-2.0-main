import { execFileSync } from "node:child_process";
import { randomBytes } from "node:crypto";
import { readFileSync, unlinkSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

/**
 * Uses curl via child_process to make HTTPS requests to Dropbox.
 * This works around Node.js not using macOS system proxy/VPN routing.
 * Handles binary data correctly by writing response body to a temp file.
 */
export function dropboxFetch(
  url: string,
  init: {
    method?: string;
    headers?: Record<string, string>;
    body?: string | Uint8Array;
  }
): Promise<Response> {
  return new Promise((resolve, reject) => {
    const tmpFile = join(tmpdir(), `dbx_${randomBytes(8).toString("hex")}`);

    try {
      const args: string[] = [
        "-s",
        "-S",
        "--max-time",
        "30",
        "-X",
        init.method || "GET",
        "-o",
        tmpFile, // Write response body to temp file (preserves binary)
        "-w",
        "%{http_code}", // Print only status code to stdout
      ];

      // Add headers
      if (init.headers) {
        for (const [key, value] of Object.entries(init.headers)) {
          args.push("-H", `${key}: ${value}`);
        }
      }

      // Add body via stdin
      if (init.body) {
        args.push("--data-binary", "@-");
      }

      args.push(url);

      const input =
        init.body instanceof Uint8Array
          ? Buffer.from(init.body)
          : init.body
            ? Buffer.from(init.body, "utf-8")
            : undefined;

      // stdout will contain just the HTTP status code
      const statusStr = execFileSync("/usr/bin/curl", args, {
        encoding: "utf-8",
        timeout: 35000,
        maxBuffer: 1024,
        input,
      }).trim();

      const statusCode = parseInt(statusStr, 10) || 500;

      // Read binary body from temp file
      let body: Buffer;
      try {
        body = readFileSync(tmpFile);
      } catch {
        body = Buffer.alloc(0);
      }

      resolve(
        new Response(new Uint8Array(body), {
          status: statusCode,
          statusText: statusCode >= 200 && statusCode < 300 ? "OK" : "Error",
        })
      );
    } catch (err) {
      reject(err);
    } finally {
      // Clean up temp file
      try {
        unlinkSync(tmpFile);
      } catch {
        // ignore
      }
    }
  });
}
