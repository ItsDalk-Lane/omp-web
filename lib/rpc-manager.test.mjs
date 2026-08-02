import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

test("RPC session startup delegates Pi runtime creation to the adapter factory", async () => {
  const source = await readFile(new URL("./rpc-manager.ts", import.meta.url), "utf8");
  const startupSource = source.slice(source.indexOf("export async function startRpcSession"));

  assert.match(startupSource, /createPiSession\(/);
  assert.doesNotMatch(startupSource, /createAgentSessionServices\(/);
  assert.doesNotMatch(startupSource, /createAgentSessionFromServices\(/);
});
