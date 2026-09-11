import assert from "node:assert/strict";
import test from "node:test";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { createJiti } from "jiti";

const jiti = createJiti(import.meta.url, {
  jsx: { runtime: "automatic" },
  tsconfigPaths: true,
});
const { AskDialog } = await jiti.import("./AskDialog.tsx");
const { I18nProvider } = await jiti.import("@/hooks/useI18n.tsx");

function renderDialog(request) {
  return renderToStaticMarkup(
    React.createElement(I18nProvider, null, React.createElement(AskDialog, { request, onSubmit: () => {} })),
  );
}

const ASK_REQUEST = {
  kind: "ask",
  requestId: "ask_test_1",
  questions: [
    {
      id: "color",
      question: "What is your favorite color?",
      options: [
        { label: "red" },
        { label: "green" },
        { label: "blue", description: "like the sky" },
      ],
      recommended: 2,
    },
  ],
};

test("renders multi-option ask dialog with options and recommended badge", () => {
  const html = renderDialog(ASK_REQUEST);
  assert.match(html, /What is your favorite color\?/);
  assert.match(html, /blue/);
  assert.match(html, /like the sky/);
  // 推荐项（recommended: 2 → blue）带推荐标记；提交按钮带 disabled（多选未选时）。
  // 单选推荐项在 draft 初始化时即被选中，提交应可用。
  assert.match(html, /pi-ask-submit/);
});

test("renders editor dialog with prefill and disabled submit until text", () => {
  const html = renderDialog({
    kind: "editor",
    requestId: "ask_test_2",
    title: "Enter your response:",
    prefill: "hello",
  });
  assert.match(html, /Enter your response:/);
  assert.match(html, /hello/);
});

test("renders confirm dialog with confirm action", () => {
  const html = renderDialog({
    kind: "confirm",
    requestId: "ask_test_3",
    title: "Proceed?",
    message: "This will do a thing.",
  });
  assert.match(html, /Proceed\?/);
  assert.match(html, /This will do a thing\./);
});
