import { ApiResponse } from "@/server/http";
import { resolveSessionPath } from "@/lib/session-reader";
import { exportFromFile } from "@oh-my-pi/pi-coding-agent/export/html";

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

    // omp 的 exportFromFile 直接返回 HTML 字符串（pi 0.82.1 需要先 shell 出 CLI
    // 或动态 import dist/core/export-html）。omp 模板已压缩，pi 时代针对
    // sortChildren/mapNodes/markActive 的字符串补丁不再适用——这些标识符在压缩后
    // 已被重命名，强行 patch 会失败。omp 自身的导出渲染负责栈安全。
    const html = await exportFromFile(filePath);
    const sessionBase = filePath.split("/").pop()?.replace(/\.jsonl$/, "") ?? "session";
    const fileName = `pi-session-${sessionBase}.html`;

    return new Response(html, {
      headers: {
        "Content-Type": "text/html; charset=utf-8",
        "Content-Disposition": getContentDisposition(fileName, inline),
        "Cache-Control": "no-cache",
      },
    });
  } catch (error) {
    return ApiResponse.json({ error: String(error) }, { status: 500 });
  }
}
