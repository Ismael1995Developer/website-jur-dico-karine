import { mkdtemp, mkdir, rm, symlink, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { GET } from "./route";

const SAMPLES: Record<string, [Buffer, string]> = {
  "a.png": [Buffer.from("89504e470d0a1a0a00", "hex"), "image/png"],
  "a.jpg": [Buffer.from("ffd8ffe000104a46", "hex"), "image/jpeg"],
  "a.jpeg": [Buffer.from("ffd8ffe000104a46", "hex"), "image/jpeg"],
  "a.gif": [Buffer.from("GIF89a...."), "image/gif"],
  "a.webp": [Buffer.from("RIFF\0\0\0\0WEBPVP8 "), "image/webp"],
  "a.avif": [Buffer.from("\0\0\0\x18ftypmif1\0\0\0\0mif1avif"), "image/avif"],
  // Extensão trocada: vale o conteúdo.
  "trocada.png": [Buffer.from("RIFF\0\0\0\0WEBPVP8 "), "image/webp"],
};

let root: string;
const get = (filename: string) =>
  GET(new Request("https://exemplo.test/"), {
    params: Promise.resolve({ filename }),
  });

beforeAll(async () => {
  root = await mkdtemp(path.join(os.tmpdir(), "uploads-"));
  const dir = path.join(root, "uploads");
  await mkdir(path.join(dir, "pasta.png"), { recursive: true });
  await writeFile(path.join(root, "fora.png"), SAMPLES["a.png"][0]);
  await symlink(path.join(root, "fora.png"), path.join(dir, "link.png"));
  await writeFile(path.join(dir, "falsa.png"), "<script>alert(1)</script>");
  await writeFile(path.join(dir, "a.svg"), "<svg/>");
  vi.stubEnv("BLOG_UPLOAD_DIR", dir);
});

afterAll(async () => {
  vi.unstubAllEnvs();
  await rm(root, { recursive: true, force: true });
});

describe("GET /uploads/<arquivo>", () => {
  it.each(Object.entries(SAMPLES))(
    "%s: 404 antes de existir, 200 logo depois de gravado",
    async (name, [bytes, type]) => {
      const before = await get(name);
      expect(before.status).toBe(404);
      expect(before.headers.get("Cache-Control")).toBe("no-store");

      await writeFile(path.join(root, "uploads", name), bytes);
      const res = await get(name);
      expect(res.status).toBe(200);
      expect(res.headers.get("Content-Type")).toBe(type);
      expect(res.headers.get("Cache-Control")).toBe(
        "public, max-age=31536000, immutable",
      );
      expect(res.headers.get("X-Content-Type-Options")).toBe("nosniff");
      expect(Buffer.from(await res.arrayBuffer())).toEqual(bytes);
    },
  );

  it.each([
    "../fora.png",
    "..%2Ffora.png",
    "..\\fora.png",
    "/etc/passwd",
    "a..png",
    ".oculto.png",
    "a.png\0.png",
    "a.svg",
    "a",
    "",
    "pasta.png",
    "link.png",
    "falsa.png",
  ])("recusa %j com 404", async (name) => {
    expect((await get(name)).status).toBe(404);
  });
});
