import { NextResponse, type NextRequest } from "next/server";
import { authenticateBearer, tokenProblem } from "@/server/mcp/auth";
import { callTool, isReadOnlyTool, listTools, SERVER_INSTRUCTIONS } from "@/server/mcp/tools";

/**
 * Orqad AI CRM MCP server (Model Context Protocol, Streamable HTTP, stateless JSON responses).
 * Connect from Claude, ChatGPT, Cursor and other MCP clients with:
 *   URL:    https://<your Orqad AI CRM domain>/api/mcp
 *   Header: Authorization: Bearer pm_pat_…   (create a token in Settings → AI assistant)
 */

const SUPPORTED = ["2025-06-18", "2025-03-26", "2024-11-05"];

type RpcRequest = { jsonrpc: "2.0"; id?: string | number | null; method: string; params?: Record<string, unknown> };

const rpcError = (id: RpcRequest["id"], code: number, message: string) => ({ jsonrpc: "2.0", id: id ?? null, error: { code, message } });

export async function POST(req: NextRequest) {
  const header = req.headers.get("authorization") ?? (req.headers.get("x-api-key") ? `Bearer ${req.headers.get("x-api-key")}` : null);
  const session = await authenticateBearer(header);
  if (!session) {
    return NextResponse.json(rpcError(null, -32001, `Unauthorized. ${tokenProblem(header)}`), {
      status: 401,
      headers: { "WWW-Authenticate": 'Bearer realm="Orqad AI CRM MCP"' },
    });
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json(rpcError(null, -32700, "Parse error: body must be JSON"), { status: 400 });
  }

  const handle = async (m: RpcRequest) => {
    if (!m || m.jsonrpc !== "2.0" || typeof m.method !== "string") return rpcError(m?.id, -32600, "Invalid request");
    const isNotification = m.id === undefined || m.id === null;
    switch (m.method) {
      case "initialize": {
        const asked = String(m.params?.protocolVersion ?? "");
        return {
          jsonrpc: "2.0",
          id: m.id,
          result: {
            protocolVersion: SUPPORTED.includes(asked) ? asked : SUPPORTED[0],
            capabilities: { tools: { listChanged: false } },
            serverInfo: { name: "propmate", title: "Orqad AI CRM", version: "1.0.0" },
            instructions: `${SERVER_INSTRUCTIONS} You are connected as ${session.user.name} (${session.user.role}) at ${session.org.name}.`,
          },
        };
      }
      case "ping":
        return { jsonrpc: "2.0", id: m.id, result: {} };
      case "tools/list":
        return { jsonrpc: "2.0", id: m.id, result: { tools: session.readOnly ? listTools().filter((t) => t.annotations.readOnlyHint) : listTools() } };
      case "tools/call": {
        const name = String(m.params?.name ?? "");
        if (session.readOnly && !isReadOnlyTool(name)) {
          return { jsonrpc: "2.0", id: m.id, result: { isError: true, content: [{ type: "text", text: "This token is read-only, so it can't change data. Create a read-and-write token in Orqad AI CRM → Settings." }] } };
        }
        return { jsonrpc: "2.0", id: m.id, result: await callTool(session, name, m.params?.arguments) };
      }
      default:
        if (isNotification) return null; // e.g. notifications/initialized
        return rpcError(m.id, -32601, `Method not found: ${m.method}`);
    }
  };

  if (Array.isArray(body)) {
    const out = (await Promise.all(body.map((m) => handle(m as RpcRequest)))).filter(Boolean);
    return out.length ? NextResponse.json(out) : new NextResponse(null, { status: 202 });
  }
  const out = await handle(body as RpcRequest);
  return out ? NextResponse.json(out) : new NextResponse(null, { status: 202 });
}

/** This server does not open server-to-client streams. */
export function GET() {
  return new NextResponse(null, { status: 405, headers: { Allow: "POST" } });
}

export function DELETE() {
  return new NextResponse(null, { status: 405, headers: { Allow: "POST" } });
}
