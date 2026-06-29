import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

const RefreshSchema = z.object({
  fileNames: z.array(z.string().min(1)).max(100),
});

export const refreshPmsWorkbooks = createServerFn({ method: "POST" })
  .inputValidator((data: unknown) => RefreshSchema.parse(data))
  .handler(async ({ data }) => {
    const { readdir, readFile } = await import("node:fs/promises");
    const path = await import("node:path");
    const { parsePmsArrayBuffer } = await import("./pms");

    const home = process.env.USERPROFILE ?? process.env.HOME ?? "";
    const roots = [
      process.env.PMS_SOURCE_DIR,
      path.join(home, "OneDrive - Bahtera Khatulistiwa Shipping", "HERI BKS", "3. PMS GENERAL"),
      path.join(home, "Downloads"),
    ].filter((root): root is string => !!root);
    const wanted = new Set(data.fileNames.map((name) => name.toLowerCase()));
    const found = new Map<string, string>();

    async function walk(directory: string) {
      if (found.size === wanted.size) return;
      let entries;
      try {
        entries = await readdir(directory, { withFileTypes: true });
      } catch {
        return;
      }
      for (const entry of entries) {
        if (found.size === wanted.size) return;
        const fullPath = path.join(directory, entry.name);
        if (entry.isDirectory()) {
          await walk(fullPath);
        } else if (wanted.has(entry.name.toLowerCase()) && !found.has(entry.name.toLowerCase())) {
          found.set(entry.name.toLowerCase(), fullPath);
        }
      }
    }

    for (const root of roots) await walk(root);

    const vessels = [];
    for (const fileName of data.fileNames) {
      const fullPath = found.get(fileName.toLowerCase());
      if (!fullPath) continue;
      const file = await readFile(fullPath);
      const buffer = file.buffer.slice(file.byteOffset, file.byteOffset + file.byteLength);
      vessels.push(parsePmsArrayBuffer(buffer, fileName));
    }
    return vessels;
  });
