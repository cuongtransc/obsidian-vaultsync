// SPDX-License-Identifier: MIT
//
// The status bar is one line shared with every other plugin. A message written
// for a notice does not fit there; the bar shows its first sentence, shortened.
import test from "node:test";
import assert from "node:assert/strict";
import { barText } from "./_status.mjs";

test("a short status is shown as it is", () => {
	assert.equal(barText("up to date, seq 42"), "up to date, seq 42");
	assert.equal(barText("syncing…"), "syncing…");
});

test("a message of several sentences keeps its first one, without the full stop", () => {
	assert.equal(
		barText("Passphrase typed but not set yet. Press Set passphrase when it is complete."),
		"Passphrase typed but not set yet",
	);
});

test("a long first sentence is cut at a word, with an ellipsis", () => {
	const out = barText(
		"This vault is encrypted and its passphrase has to be entered in the plugin settings before anything is downloaded.",
	);
	assert.ok(out.length <= 48, `${out.length} characters: ${out}`);
	assert.ok(out.endsWith("…"));
	assert.ok(!out.includes("  ") && !/\s…$/.test(out));
});

test("a full stop inside a number or a path does not end the sentence", () => {
	assert.equal(barText("downloaded 3, skipped 0 in 1.5s"), "downloaded 3, skipped 0 in 1.5s");
	assert.equal(barText("error: notes/a.b.md is locked"), "error: notes/a.b.md is locked");
});
