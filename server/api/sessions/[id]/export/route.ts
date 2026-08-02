import { ApiResponse } from "@/server/http";
import { resolveSessionPath } from "@/lib/session-reader";
import { exportFromFile } from "@oh-my-pi/pi-coding-agent/export/html";
import { mkdtempSync, readFileSync, rmSync } from "fs";
import { tmpdir } from "os";
import { join } from "path";

export const runtime = "nodejs";

function encodeHeaderValue(value: string): string {
  return encodeURIComponent(value).replace(/[!'()*]/g, (ch) =>
    `%${ch.charCodeAt(0).toString(16).toUpperCase()}`
  );
}

function getContentDisposition(fileName: string, inline: boolean): string {
  const fallback = fileName.replace(/[^\x20-\x7E]|["\\;\r\n]/g, "_") || "session.html";
  const disposition = inline ? "inline" : "attachment";
  return `${disposition}; filename="${fallback}"; filename*=UTF-8''${encodeHeaderValue(fileName)}`;
}

export async function GET(
  req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  const inline = new URL(req.url).searchParams.get("inline") === "1";

  try {
    const filePath = await resolveSessionPath(id);
    if (!filePath) {
      return ApiResponse.json({ error: "Session not found" }, { status: 404 });
    }

    // omp 17.2.4 的 exportFromFile 总是写文件并返回输出路径（无选项时写到
    // cwd 下的默认文件名），不再像 pi 0.82.1 那样直接返回 HTML 字符串。这里用
    // 一个临时目录承接输出，读回 HTML 后立即清理。
    const sessionBase = filePath.split("/").pop()?.replace(/\.jsonl$/, "") ?? "session";
    const fileName = `pi-session-${sessionBase}.html`;
    const tempDir = mkdtempSync(join(tmpdir(), "pi-web-export-"));
    const tempOutput = join(tempDir, fileName);
    try {
      await exportFromFile(filePath, { outputPath: tempOutput });
      const html = readFileSync(tempOutput, "utf8");
      return new Response(html, {
        headers: {
          "Content-Type": "text/html; charset=utf-8",
          "Content-Disposition": getContentDisposition(fileName, inline),
          "Cache-Control": "no-cache",
        },
      });
    } finally {
      rmSync(tempDir, { recursive: true, force: true });
    }
  } catch (error) {
    return ApiResponse.json({ error: String(error) }, { status: 500 });
  }
}
