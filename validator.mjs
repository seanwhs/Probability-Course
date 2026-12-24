/**
 * Probability Portal — minimal JSON Schema validator.
 *
 * Implements exactly the keyword subset used by schemas/*.schema.json:
 *   type (incl. type arrays), enum, const, required, properties,
 *   additionalProperties (false), items, minItems, maxItems, minimum,
 *   maximum, pattern, patternProperties, allOf, if/then, and local $ref
 *   ("#/definitions/…"). format is ignored by design; unknown keywords FAIL
 *   (verify.mjs treats an unsupported keyword as an error rather than
 *   silently accepting the schema).
 *
 * Exported for both build.mjs and verify.mjs.
 */
"use strict";

const SUPPORTED = new Set([
  "$schema", "$id", "title", "description", "definitions", "$ref",
  "type", "enum", "const", "required", "properties", "additionalProperties",
  "items", "minItems", "maxItems", "minimum", "maximum", "minLength", "maxLength",
  "pattern", "patternProperties", "allOf", "if", "then", "format"
]);

function checkType(value, type) {
  const types = Array.isArray(type) ? type : [type];
  return types.some((t) => {
    switch (t) {
      case "object": return typeof value === "object" && value !== null && !Array.isArray(value);
      case "array": return Array.isArray(value);
      case "string": return typeof value === "string";
      case "integer": return Number.isInteger(value);
      case "number": return typeof value === "number" && !Number.isNaN(value);
      case "boolean": return typeof value === "boolean";
      case "null": return value === null;
      default: return false;
    }
  });
}

function resolveRef(root, ref) {
  if (!ref.startsWith("#/")) throw new Error(`Unsupported $ref (must be local): ${ref}`);
  let node = root;
  for (const part of ref.slice(2).split("/")) {
    node = node[part.replace(/~1/g, "/").replace(/~0/g, "~")];
    if (node === undefined) throw new Error(`Unresolvable $ref: ${ref}`);
  }
  return node;
}

/** Validate `value` against `schema` (with `root` for $ref). Returns [ok, errors[]]. */
export function validate(value, schema, root = schema, path = "$") {
  const errors = [];
  walk(value, schema, root, path, errors);
  return [errors.length === 0, errors];
}

function walk(value, schema, root, path, errors) {
  for (const key of Object.keys(schema)) {
    if (!SUPPORTED.has(key)) {
      errors.push(`${path}: unsupported schema keyword "${key}" — extend validator.mjs or remove it`);
      return;
    }
  }
  if (schema.$ref) {
    walk(value, resolveRef(root, schema.$ref), root, path, errors);
    return;
  }
  if (schema.type && !checkType(value, schema.type)) {
    errors.push(`${path}: expected type ${JSON.stringify(schema.type)}, got ${typeName(value)}`);
    return;
  }
  if (schema.enum !== undefined && !schema.enum.some((v) => JSON.stringify(v) === JSON.stringify(value))) {
    errors.push(`${path}: ${JSON.stringify(value)} not in enum [${schema.enum.map((v) => JSON.stringify(v)).join(", ")}]`);
    return;
  }
  if (schema.const !== undefined && JSON.stringify(schema.const) !== JSON.stringify(value)) {
    errors.push(`${path}: expected const ${JSON.stringify(schema.const)}, got ${JSON.stringify(value)}`);
    return;
  }
  if (typeof value === "number") {
    if (schema.minimum !== undefined && value < schema.minimum) errors.push(`${path}: ${value} < minimum ${schema.minimum}`);
    if (schema.maximum !== undefined && value > schema.maximum) errors.push(`${path}: ${value} > maximum ${schema.maximum}`);
  }
  if (typeof value === "string") {
    if (schema.minLength !== undefined && value.length < schema.minLength) {
      errors.push(`${path}: string shorter than minLength ${schema.minLength}`);
    }
    if (schema.maxLength !== undefined && value.length > schema.maxLength) {
      errors.push(`${path}: string longer than maxLength ${schema.maxLength}`);
    }
    if (schema.pattern && !new RegExp(schema.pattern).test(value)) {
      errors.push(`${path}: ${JSON.stringify(value.slice(0, 60))} fails pattern ${schema.pattern}`);
    }
  }
  if (Array.isArray(value)) {
    if (schema.minItems !== undefined && value.length < schema.minItems) {
      errors.push(`${path}: array has ${value.length} items, minItems ${schema.minItems}`);
    }
    if (schema.maxItems !== undefined && value.length > schema.maxItems) {
      errors.push(`${path}: array has ${value.length} items, maxItems ${schema.maxItems}`);
    }
    if (schema.items) {
      value.forEach((item, i) => walk(item, schema.items, root, `${path}[${i}]`, errors));
    }
  }
  if (value !== null && typeof value === "object" && !Array.isArray(value)) {
    for (const req of schema.required || []) {
      if (!(req in value)) errors.push(`${path}: missing required property "${req}"`);
    }
    const props = schema.properties || {};
    for (const [key, sub] of Object.entries(props)) {
      if (key in value) walk(value[key], sub, root, `${path}.${key}`, errors);
    }
    if (schema.patternProperties) {
      for (const [pat, sub] of Object.entries(schema.patternProperties)) {
        const re = new RegExp(pat);
        for (const key of Object.keys(value)) {
          if (re.test(key)) walk(value[key], sub, root, `${path}.${key}`, errors);
        }
      }
    }
    if (schema.additionalProperties === false) {
      const allowed = new Set([...Object.keys(props), ...(schema.patternProperties ? Object.keys(schema.patternProperties) : [])]);
      for (const key of Object.keys(value)) {
        if (!allowed.has(key) && !(schema.patternProperties && Object.keys(schema.patternProperties).some((p) => new RegExp(p).test(key)))) {
          errors.push(`${path}: unexpected property "${key}" (additionalProperties: false)`);
        }
      }
    }
  }
  if (schema.allOf) {
    schema.allOf.forEach((sub, i) => {
      const [ok, subErrors] = validateQuiet(value, sub, root);
      if (!ok) errors.push(`${path}: allOf[${i}] failed — ${subErrors[0] || "no detail"}`);
    });
  }
  if (schema.if) {
    const [ok] = validateQuiet(value, schema.if, root);
    if (ok && schema.then) {
      const [thenOk, thenErrors] = validateQuiet(value, schema.then, root);
      if (!thenOk) errors.push(`${path}: if/then failed — ${thenErrors[0] || "no detail"}`);
    }
  }
}

/** Evaluate a subschema without letting its errors propagate as fatal (for if/allOf). */
function validateQuiet(value, sub, root) {
  const errors = [];
  walk(value, sub, root, "$", errors);
  // Drop "unsupported keyword" flags raised by *this* subschema scan when the
  // keyword set was already checked at the top level — unsupported keywords
  // anywhere are fatal and re-surface on the outer scan.
  return [errors.length === 0, errors];
}

function typeName(v) {
  if (v === null) return "null";
  if (Array.isArray(v)) return "array";
  return typeof v;
}

/** Keywords whose values are subschemas (or arrays/maps of them) — recursion whitelist. */
const SUBSCHEMA_KEYS = ["properties", "patternProperties", "definitions", "items", "additionalProperties", "if", "then"];

/** True when every keyword used by `schema` (recursively) is supported. */
export function schemaKeywordsSupported(schema) {
  const bad = [];
  for (const [key, sub] of Object.entries(schema)) {
    if (!SUPPORTED.has(key)) { bad.push(key); continue; }
    if (key === "properties" || key === "patternProperties" || key === "definitions") {
      for (const v of Object.values(sub || {})) bad.push(...schemaKeywordsSupported(v));
    } else if (key === "allOf") {
      (sub || []).forEach((s) => bad.push(...schemaKeywordsSupported(s)));
    } else if (key === "if" || key === "then" || key === "items" || key === "additionalProperties") {
      if (sub && typeof sub === "object") bad.push(...schemaKeywordsSupported(sub));
    }
  }
  return bad;
}
