import "server-only";

import { parse } from "parse5";
import type { DefaultTreeAdapterTypes } from "parse5";

import type {
  PageContext,
  PageFormCounts,
} from "../../domain/analysis/types";

export const MAX_PAGE_TEXT_CHARS = 100_000;

export const MAX_TITLE_CHARS = 300;
const MAX_FORM_COUNT = 100;
const MAX_FORM_ACTIONS = 20;

const SKIPPED_TAGS = new Set([
  "script",
  "style",
  "noscript",
  "template",
  "svg",
]);

const CONTROL_CHARACTER_PATTERN =
  /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f-\u009f]/g;
const WHITESPACE_RUN_PATTERN = /\s+/g;
const URL_WITH_SCHEME_PATTERN = /^[a-z][a-z0-9+.-]*:/i;

const TEXT_TRUNCATED_WARNING =
  "Page text was truncated to the safe extraction limit.";
const EMPTY_PAGE_WARNING =
  "The page had no readable static text; it may rely on JavaScript.";
const PARSE_FAILURE_WARNING =
  "The page HTML could not be parsed safely.";

type AnyNode = DefaultTreeAdapterTypes.Node;
type ElementNode = DefaultTreeAdapterTypes.Element;
type TextNode = DefaultTreeAdapterTypes.TextNode;

type WalkState = {
  readonly textParts: string[];
  readonly formCounts: PageFormCounts;
  readonly formActions: string[];
  readonly seenFormActions: Set<string>;
  textWasTruncated: boolean;
};

function isTextNode(node: AnyNode): node is TextNode {
  return node.nodeName === "#text" && "value" in node;
}

function isElementNode(node: AnyNode): node is ElementNode {
  return "tagName" in node && typeof node.tagName === "string";
}

function hasChildNodes(
  node: AnyNode,
): node is DefaultTreeAdapterTypes.ParentNode {
  return "childNodes" in node;
}

function normalizeText(value: string): string {
  return value
    .replace(CONTROL_CHARACTER_PATTERN, " ")
    .replace(WHITESPACE_RUN_PATTERN, " ")
    .trim();
}

function truncateText(value: string, maxChars: number): string {
  if (value.length <= maxChars) {
    return value;
  }

  let end = maxChars;
  const lastCodeUnit = value.charCodeAt(end - 1);
  if (lastCodeUnit >= 0xd800 && lastCodeUnit <= 0xdbff) {
    end -= 1;
  }

  return value.slice(0, end);
}

function getAttribute(element: ElementNode, name: string): string | null {
  for (const attribute of element.attrs) {
    if (attribute.name.toLowerCase() === name) {
      return attribute.value;
    }
  }

  return null;
}

function textContent(node: AnyNode): string {
  const parts: string[] = [];

  function collect(current: AnyNode): void {
    if (isTextNode(current)) {
      parts.push(current.value);
      return;
    }

    if (hasChildNodes(current)) {
      for (const child of current.childNodes) {
        collect(child);
      }
    }
  }

  collect(node);
  return parts.join(" ");
}

function findFirstElement(
  node: AnyNode,
  tagName: string,
): ElementNode | null {
  if (
    isElementNode(node) &&
    node.tagName.toLowerCase() === tagName
  ) {
    return node;
  }

  if (!hasChildNodes(node)) {
    return null;
  }

  for (const child of node.childNodes) {
    const found = findFirstElement(child, tagName);
    if (found !== null) {
      return found;
    }
  }

  return null;
}

function incrementCount(value: number): number {
  return Math.min(MAX_FORM_COUNT, value + 1);
}

function resolveFormAction(
  action: string | null,
  finalUrl: string,
): string | null {
  if (action === null) {
    return null;
  }

  const trimmed = action.trim();
  if (trimmed.length === 0 || trimmed.startsWith("#")) {
    return null;
  }

  // Let the URL parser resolve relative actions and reject malformed values.
  try {
    if (!URL_WITH_SCHEME_PATTERN.test(trimmed) && !trimmed.startsWith("/")) {
      return resolveFormAction(new URL(trimmed, finalUrl).toString(), finalUrl);
    }

    const resolved = new URL(trimmed, finalUrl);
    if (resolved.protocol !== "http:" && resolved.protocol !== "https:") {
      return null;
    }
    resolved.hash = "";
    return resolved.toString();
  } catch {
    return null;
  }
}

function walk(
  node: AnyNode,
  state: WalkState,
  finalUrl: string,
): void {
  if (isTextNode(node)) {
    state.textParts.push(node.value);
    return;
  }

  if (!isElementNode(node)) {
    if (hasChildNodes(node)) {
      for (const child of node.childNodes) {
        walk(child, state, finalUrl);
      }
    }
    return;
  }

  const tagName = node.tagName.toLowerCase();

  // Title is extracted separately; executable and inert template/SVG content
  // must never become page text.
  if (tagName === "head" || SKIPPED_TAGS.has(tagName)) {
    return;
  }

  if (tagName === "input") {
    const inputType = (getAttribute(node, "type") ?? "text").toLowerCase();
    if (inputType === "password") {
      state.formCounts.password = incrementCount(state.formCounts.password);
    } else if (inputType === "email") {
      state.formCounts.email = incrementCount(state.formCounts.email);
    } else if (inputType === "hidden") {
      state.formCounts.hidden = incrementCount(state.formCounts.hidden);
    }
  } else if (tagName === "form") {
    const action = resolveFormAction(
      getAttribute(node, "action"),
      finalUrl,
    );
    if (
      action !== null &&
      !state.seenFormActions.has(action) &&
      state.formActions.length < MAX_FORM_ACTIONS
    ) {
      state.seenFormActions.add(action);
      state.formActions.push(action);
    }
  }

  for (const child of node.childNodes) {
    walk(child, state, finalUrl);
  }
}

export function extractPageContext(
  html: string,
  finalUrl: string,
): PageContext {
  let document: AnyNode;

  try {
    document = parse(html);
  } catch {
    return {
      finalUrl,
      title: null,
      text: "",
      formCounts: { password: 0, email: 0, hidden: 0 },
      warnings: [PARSE_FAILURE_WARNING],
    };
  }

  const head = findFirstElement(document, "head");
  const titleElement =
    head === null ? null : findFirstElement(head, "title");
  const title =
    titleElement === null
      ? null
      : truncateText(normalizeText(textContent(titleElement)), MAX_TITLE_CHARS);

  const state: WalkState = {
    textParts: [],
    formCounts: { password: 0, email: 0, hidden: 0 },
    formActions: [],
    seenFormActions: new Set(),
    textWasTruncated: false,
  };

  walk(document, state, finalUrl);

  const normalizedText = normalizeText(state.textParts.join(" "));
  const text = truncateText(normalizedText, MAX_PAGE_TEXT_CHARS);
  state.textWasTruncated = text.length < normalizedText.length;

  const warnings: string[] = [];
  if (state.textWasTruncated) {
    warnings.push(TEXT_TRUNCATED_WARNING);
  }
  if (text.length === 0) {
    warnings.push(EMPTY_PAGE_WARNING);
  }

  const context: PageContext = {
    finalUrl,
    title: title === null || title.length === 0 ? null : title,
    text,
    formCounts: state.formCounts,
    warnings,
  };

  if (state.formActions.length > 0) {
    context.formActions = state.formActions;
  }

  return context;
}
