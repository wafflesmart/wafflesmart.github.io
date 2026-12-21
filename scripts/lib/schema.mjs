// A small JSON Schema (draft 2020-12) subset validator. Zero dependencies.
//
// Supported keywords: type, enum, const, pattern, minLength, maxLength,
// minimum, maximum, required, properties, additionalProperties,
// propertyNames, items, minItems, maxItems, uniqueItems, allOf, anyOf,
// oneOf, $ref (local "#/..." and sibling files "x.schema.json#/..."), $defs.
// Annotation keywords ($schema, $id, title, description, format) are ignored.

import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const KNOWN = new Set([
  'type', 'enum', 'const', 'pattern', 'minLength', 'maxLength', 'minimum',
  'maximum', 'required', 'properties', 'additionalProperties', 'propertyNames',
  'items', 'minItems', 'maxItems', 'uniqueItems', 'allOf', 'anyOf', 'oneOf',
  '$ref', '$defs', '$schema', '$id', 'title', 'description', 'format',
]);

/** Loads schemas by file name from one directory, caching each. */
export function schemaLoader(dir) {
  const cache = new Map();
  return function load(name) {
    if (!cache.has(name)) cache.set(name, JSON.parse(readFileSync(join(dir, name), 'utf8')));
    return cache.get(name);
  };
}

/**
 * Validates data against schema. Returns a list of "path: message" strings.
 * `load(name)` returns another schema document for cross-file $refs.
 */
export function validate(schema, data, load = noLoader) {
  const errors = [];
  check(schema, data, '$', { doc: schema, load, errors });
  return errors;
}

function noLoader(name) {
  throw new Error(`cannot load schema ${name}: no loader given`);
}

function check(schema, value, path, ctx) {
  if (schema === true || schema === undefined) return;
  if (schema === false) return fail(ctx, path, 'is not allowed');
  for (const key of Object.keys(schema)) {
    if (!KNOWN.has(key)) throw new Error(`unsupported schema keyword "${key}" at ${path}`);
  }
  if (schema.$ref) checkRef(schema.$ref, value, path, ctx);
  if (schema.type && !matchesType(schema.type, value)) {
    return fail(ctx, path, `should be ${[].concat(schema.type).join(' or ')}, got ${typeName(value)}`);
  }
  checkValue(schema, value, path, ctx);
  if (typeName(value) === 'string') checkString(schema, value, path, ctx);
  if (typeName(value) === 'number' || typeName(value) === 'integer') checkNumber(schema, value, path, ctx);
  if (Array.isArray(value)) checkArray(schema, value, path, ctx);
  if (typeName(value) === 'object') checkObject(schema, value, path, ctx);
  checkCombinators(schema, value, path, ctx);
}

function fail(ctx, path, message) {
  ctx.errors.push(`${path}: ${message}`);
}

function typeName(value) {
  if (value === null) return 'null';
  if (Array.isArray(value)) return 'array';
  if (Number.isInteger(value)) return 'integer';
  return typeof value;
}

function matchesType(type, value) {
  const actual = typeName(value);
  return [].concat(type).some((t) => t === actual || (t === 'number' && actual === 'integer'));
}

function checkRef(ref, value, path, ctx) {
  const [file, pointer = ''] = ref.split('#');
  const doc = file ? ctx.load(file) : ctx.doc;
  const target = resolvePointer(doc, pointer, ref);
  check(target, value, path, { ...ctx, doc });
}

function resolvePointer(doc, pointer, ref) {
  let node = doc;
  for (const part of pointer.split('/').filter(Boolean)) {
    node = node?.[part.replace(/~1/g, '/').replace(/~0/g, '~')];
  }
  if (node === undefined) throw new Error(`unresolved $ref ${ref}`);
  return node;
}

function checkValue(schema, value, path, ctx) {
  if (schema.enum && !schema.enum.some((e) => deepEqual(e, value))) {
    fail(ctx, path, `should be one of ${schema.enum.map((e) => JSON.stringify(e)).join(', ')}, got ${JSON.stringify(value)}`);
  }
  if ('const' in schema && !deepEqual(schema.const, value)) {
    fail(ctx, path, `should be ${JSON.stringify(schema.const)}, got ${JSON.stringify(value)}`);
  }
}

function checkString(schema, value, path, ctx) {
  if (schema.minLength !== undefined && value.length < schema.minLength) fail(ctx, path, `should have at least ${schema.minLength} characters`);
  if (schema.maxLength !== undefined && value.length > schema.maxLength) fail(ctx, path, `should have at most ${schema.maxLength} characters`);
  if (schema.pattern && !new RegExp(schema.pattern, 'u').test(value)) fail(ctx, path, `"${value}" does not match ${schema.pattern}`);
}

function checkNumber(schema, value, path, ctx) {
  if (schema.minimum !== undefined && value < schema.minimum) fail(ctx, path, `should be >= ${schema.minimum}`);
  if (schema.maximum !== undefined && value > schema.maximum) fail(ctx, path, `should be <= ${schema.maximum}`);
}

function checkArray(schema, value, path, ctx) {
  if (schema.minItems !== undefined && value.length < schema.minItems) fail(ctx, path, `should have at least ${schema.minItems} items`);
  if (schema.maxItems !== undefined && value.length > schema.maxItems) fail(ctx, path, `should have at most ${schema.maxItems} items`);
  if (schema.uniqueItems) {
    const seen = new Set();
    value.forEach((item, i) => {
      const key = JSON.stringify(item);
      if (seen.has(key)) fail(ctx, `${path}[${i}]`, `duplicate item ${key}`);
      seen.add(key);
    });
  }
  if (schema.items !== undefined) value.forEach((item, i) => check(schema.items, item, `${path}[${i}]`, ctx));
}

function checkObject(schema, value, path, ctx) {
  for (const key of schema.required || []) {
    if (!(key in value)) fail(ctx, path, `missing required field "${key}"`);
  }
  const props = schema.properties || {};
  for (const [key, child] of Object.entries(value)) {
    const childPath = `${path}.${key}`;
    if (schema.propertyNames) check(schema.propertyNames, key, `${path} key "${key}"`, ctx);
    if (key in props) check(props[key], child, childPath, ctx);
    else if (schema.additionalProperties === false) fail(ctx, childPath, 'is not an allowed field');
    else if (typeof schema.additionalProperties === 'object') check(schema.additionalProperties, child, childPath, ctx);
  }
}

function checkCombinators(schema, value, path, ctx) {
  for (const sub of schema.allOf || []) check(sub, value, path, ctx);
  if (schema.anyOf && countMatches(schema.anyOf, value, path, ctx) === 0) {
    fail(ctx, path, 'does not match any allowed shape');
  }
  if (schema.oneOf && countMatches(schema.oneOf, value, path, ctx) !== 1) {
    fail(ctx, path, 'should match exactly one allowed shape');
  }
}

function countMatches(schemas, value, path, ctx) {
  return schemas.filter((sub) => {
    const errors = [];
    check(sub, value, path, { ...ctx, errors });
    return errors.length === 0;
  }).length;
}

function deepEqual(a, b) {
  return JSON.stringify(a) === JSON.stringify(b);
}
