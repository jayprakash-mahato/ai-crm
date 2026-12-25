import Ajv from "ajv";
import { GoogleGenAI } from "@google/genai";
import { env } from "../config/env.js";
import { ApiError } from "../utils/ApiError.js";

const MAX_SCHEMA_BYTES = 16 * 1024;
const MAX_SCHEMA_DEPTH = 8;
const MAX_SCHEMA_NODES = 200;
const MAX_SCHEMA_PROPERTIES = 60;
const MAX_SCHEMA_ARRAY_ITEMS = 100;
const ALLOWED_SCHEMA_KEYWORDS = new Set([
  "type",
  "properties",
  "required",
  "items",
  "enum",
  "const",
  "additionalProperties",
  "minimum",
  "maximum",
  "exclusiveMinimum",
  "exclusiveMaximum",
  "minLength",
  "maxLength",
  "minItems",
  "maxItems",
  "title",
  "description",
]);
const ALLOWED_SCHEMA_TYPES = new Set([
  "object",
  "array",
  "string",
  "integer",
  "number",
  "boolean",
  "null",
]);
const DANGEROUS_PROPERTY_NAMES = new Set([
  "__proto__",
  "constructor",
  "prototype",
]);

const ajv = new Ajv({ allErrors: false, strict: true });
let client;

const isRecord = (value) =>
  value !== null && typeof value === "object" && !Array.isArray(value);

const inspectSchemaNode = (node, state, depth) => {
  if (!isRecord(node) || depth > MAX_SCHEMA_DEPTH) {
    throw new ApiError(400, "Response schema is invalid or too deeply nested");
  }
  state.nodes += 1;
  if (state.nodes > MAX_SCHEMA_NODES) {
    throw new ApiError(400, "Response schema is too complex");
  }

  for (const [keyword, value] of Object.entries(node)) {
    if (!ALLOWED_SCHEMA_KEYWORDS.has(keyword)) {
      throw new ApiError(400, `Unsupported response schema keyword: ${keyword}`);
    }
    if (keyword === "type" && !ALLOWED_SCHEMA_TYPES.has(value)) {
      throw new ApiError(400, "Response schema contains an unsupported type");
    }
    if (keyword === "properties") {
      if (!isRecord(value)) {
        throw new ApiError(400, "Response schema properties must be an object");
      }
      const propertyNames = Object.keys(value);
      state.properties += propertyNames.length;
      if (state.properties > MAX_SCHEMA_PROPERTIES) {
        throw new ApiError(400, "Response schema defines too many properties");
      }
      for (const name of propertyNames) {
        if (DANGEROUS_PROPERTY_NAMES.has(name)) {
          throw new ApiError(400, "Response schema contains an invalid property");
        }
        inspectSchemaNode(value[name], state, depth + 1);
      }
    } else if (keyword === "items") {
      inspectSchemaNode(value, state, depth + 1);
    } else if (keyword === "additionalProperties" && isRecord(value)) {
      inspectSchemaNode(value, state, depth + 1);
    } else if (keyword === "required" || keyword === "enum") {
      if (!Array.isArray(value) || value.length > MAX_SCHEMA_ARRAY_ITEMS) {
        throw new ApiError(400, `Response schema ${keyword} must be a bounded array`);
      }
    } else if (
      keyword === "title" ||
      keyword === "description"
    ) {
      if (typeof value !== "string" || value.length > 512) {
        throw new ApiError(400, `Response schema ${keyword} is too long`);
      }
    }
  }
};

export const compileResponseSchema = (schema) => {
  if (!isRecord(schema) || schema.type !== "object") {
    throw new ApiError(400, "Response schema must describe a JSON object");
  }
  if (Buffer.byteLength(JSON.stringify(schema), "utf8") > MAX_SCHEMA_BYTES) {
    throw new ApiError(400, "Response schema is too large");
  }
  inspectSchemaNode(schema, { nodes: 0, properties: 0 }, 0);

  try {
    return ajv.compile(schema);
  } catch {
    throw new ApiError(400, "Response schema is not valid JSON Schema");
  }
};

export const parseAndValidateResponse = (outputText, validate) => {
  if (typeof outputText !== "string" || outputText.trim().length === 0) {
    throw new ApiError(502, "Gemini returned no structured text");
  }

  const text = outputText.trim();
  const fencedJson = /^```(?:json)?\s*([\s\S]*?)\s*```$/i.exec(text);
  const firstObject = text.indexOf("{");
  const lastObject = text.lastIndexOf("}");
  const candidate =
    fencedJson?.[1] ??
    (firstObject >= 0 && lastObject > firstObject
      ? text.slice(firstObject, lastObject + 1)
      : text);
  let output;
  try {
    output = JSON.parse(candidate);
  } catch {
    throw new ApiError(502, "Gemini returned invalid JSON");
  }
  if (!validate(output)) {
    throw new ApiError(502, "Gemini output did not match the requested schema");
  }
  return output;
};

const getGeminiClient = () => {
  if (!env.geminiApiKey) {
    throw new ApiError(503, "Gemini API is not configured");
  }
  if (!client) {
    client = new GoogleGenAI({ apiKey: env.geminiApiKey });
  }
  return client;
};

export const mapGeminiProviderError = (error) => {
  if (
    error?.name === "AbortError" ||
    /timeout/i.test(error?.name || "")
  ) {
    return new ApiError(504, "Gemini request timed out");
  }
  const status = error?.status ?? error?.statusCode;
  const message = typeof error?.message === "string" ? error.message : "";
  if (
    status === 401 ||
    status === 403 ||
    /api[_ -]?key.{0,40}(invalid|not valid)|invalid api key/i.test(message)
  ) {
    return new ApiError(503, "Gemini API credentials are not accepted");
  }
  if (status === 429) {
    return new ApiError(503, "Gemini is temporarily rate limited");
  }
  if (status === 503) {
    return new ApiError(503, "Gemini is temporarily unavailable");
  }
  if (status === 404) {
    return new ApiError(503, "The configured Gemini model is unavailable");
  }
  return new ApiError(502, "Gemini request failed");
};

export const shouldUseFallbackModel = (error) =>
  (error?.status ?? error?.statusCode) === 503;

const logProviderError = (error, model = env.geminiModel) => {
  let message =
    typeof error?.message === "string"
      ? error.message.slice(0, 500)
      : "Unknown Gemini provider error";
  if (env.geminiApiKey) {
    message = message.split(env.geminiApiKey).join("[REDACTED]");
  }

  console.error("Gemini provider request failed", {
    model,
    status: error?.status ?? error?.statusCode,
    code: typeof error?.code === "string" ? error.code.slice(0, 100) : undefined,
    message,
  });
};

export const generateStructuredJson = async ({
  prompt,
  schema,
  systemInstruction,
}) => {
  const validate = compileResponseSchema(schema);
  const ai = getGeminiClient();

  const createInteraction = (model) =>
    ai.interactions.create(
      {
        model,
        input: prompt,
        ...(systemInstruction ? { system_instruction: systemInstruction } : {}),
        response_format: {
          type: "text",
          mime_type: "application/json",
          schema,
        },
        generation_config: {
          max_output_tokens: env.geminiMaxOutputTokens,
        },
        store: false,
      },
      { timeout_ms: env.geminiRequestTimeoutMs },
    );

  let interaction;
  try {
    interaction = await createInteraction(env.geminiModel);
  } catch (error) {
    logProviderError(error);
    if (
      !shouldUseFallbackModel(error) ||
      !env.geminiFallbackModel ||
      env.geminiFallbackModel === env.geminiModel
    ) {
      throw mapGeminiProviderError(error);
    }

    console.warn("Gemini primary model unavailable; trying fallback", {
      primaryModel: env.geminiModel,
      fallbackModel: env.geminiFallbackModel,
    });
    try {
      interaction = await createInteraction(env.geminiFallbackModel);
    } catch (fallbackError) {
        logProviderError(fallbackError, env.geminiFallbackModel);
      throw mapGeminiProviderError(fallbackError);
    }
  }

  return parseAndValidateResponse(interaction.output_text, validate);
};
