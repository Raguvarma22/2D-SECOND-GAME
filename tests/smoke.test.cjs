const assert = require("node:assert/strict");
const { execFileSync } = require("node:child_process");
const { existsSync, readFileSync } = require("node:fs");
const path = require("node:path");
const test = require("node:test");

const root = path.resolve(__dirname, "..");
const htmlPath = path.join(root, "index.html");
const html = readFileSync(htmlPath, "utf8");

test("GitHub Pages entry point exists with the correct lowercase name", () => {
  assert.equal(path.basename(htmlPath), "index.html");
  assert.match(html, /<title>ECLIPSE/);
});

test("HTML references existing local styles and game script", () => {
  const assetPaths = [
    ...Array.from(html.matchAll(/href="([^"]+\.css)"/g), (match) => match[1]),
    ...Array.from(html.matchAll(/src="([^"]+\.js)"/g), (match) => match[1])
  ];

  assert.ok(assetPaths.length >= 2);
  for (const assetPath of assetPaths) {
    assert.ok(existsSync(path.join(root, assetPath)), `${assetPath} should exist`);
  }
});

test("game script passes the Node.js syntax check", () => {
  execFileSync(process.execPath, ["--check", path.join(root, "script.js")]);
});
