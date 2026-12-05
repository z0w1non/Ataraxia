import path from "node:path";
import { createRequire } from "node:module";
import { createInterface } from "node:readline";

const sdkRoot = process.env.ATARAXIA_LMSTUDIO_SDK_ROOT;
if (!sdkRoot) process.exit(2);

const loadSdk = createRequire(path.join(sdkRoot, "ataraxia-sdk-loader.cjs"));
const { Chat, LMStudioClient } = loadSdk("@lmstudio/sdk");
const clients = new Map();
const models = new Map();
const input = createInterface({ input: process.stdin, crlfDelay: Infinity });

function send(value) {
  process.stdout.write(`${JSON.stringify(value)}\n`);
}

async function close() {
  input.close();
  for (const client of clients.values()) {
    if (typeof client[Symbol.asyncDispose] === "function") await client[Symbol.asyncDispose]();
  }
  process.exit(0);
}

input.on("line", async (line) => {
  let request;
  try {
    request = JSON.parse(line);
    if (request?.action === "close") {
      await close();
      return;
    }
    if (typeof request?.base_url !== "string" || !/^ws:\/\/(localhost|127(?:\.\d{1,3}){3}|\[::1\]):\d+$/.test(request.base_url)) throw new Error("invalid endpoint");
    if (typeof request.model_id !== "string" || !/^[A-Za-z0-9][A-Za-z0-9._:/-]{0,127}$/.test(request.model_id)) throw new Error("invalid model");
    const cacheKey = `${request.base_url}\n${request.model_id}`;
    let modelPromise = models.get(cacheKey);
    if (!modelPromise) {
      let client = clients.get(request.base_url);
      if (!client) {
        client = new LMStudioClient({ baseUrl: request.base_url });
        clients.set(request.base_url, client);
      }
      const loadedModels = await client.llm.listLoaded();
      if (!loadedModels.some((loadedModel) => loadedModel.identifier === request.model_id)) throw new Error("selected model is not loaded");
      modelPromise = client.llm.model(request.model_id);
      models.set(cacheKey, modelPromise);
    }
    const model = await modelPromise;
    let text;
    if (typeof request.value === "string") text = request.value;
    else if (Array.isArray(request.value)) {
      if (request.value.some((message) => !message || typeof message.role !== "string" || typeof message.content !== "string")) throw new Error("unsupported message content");
      const chat = Chat.from(request.value);
      text = await model.applyPromptTemplate(chat);
    } else throw new Error("invalid tokenization input");
    const tokenCount = await model.countTokens(text);
    if (!Number.isSafeInteger(tokenCount) || tokenCount < 0) throw new Error("invalid count");
    send({ token_count: tokenCount });
  } catch {
    send({ error_code: "token_count_failed" });
  }
});
