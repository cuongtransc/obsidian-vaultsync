// SPDX-License-Identifier: MIT
//
// The status bar is one line shared with every other plugin. A message written
// for a notice does not fit there; the bar shows its first sentence, shortened.
import test from "node:test";
import assert from "node:assert/strict";
import { barText, statusView } from "./_status.mjs";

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

const at = (over) => statusView({ kind: "ok", text: "up to date, seq 42", locked: false, encrypted: true, readOnly: false, pending: 0, ...over });
const labels = (v) => v.items.map((i) => (i.text ? `${i.icon} ${i.text}` : i.icon));

test("a synced vault is one icon, and the tooltip keeps every word", () => {
	const v = at({});
	assert.deepEqual(labels(v), ["circle-check"]);
	assert.equal(v.tooltip, "VaultSync: up to date, seq 42 · encrypted");
});

test("syncing and not connected have their own icon and no words", () => {
	assert.deepEqual(at({ kind: "busy", text: "12 in, a.md" }).items, [{ icon: "refresh-cw", tone: "busy" }]);
	assert.deepEqual(at({ kind: "off", text: "not connected" }).items, [{ icon: "cloud-off" }]);
});

test("an error and a stopped sync say in short what is wrong", () => {
	assert.deepEqual(at({ kind: "error", text: "error: could not connect", short: "server unreachable" }).items, [
		{ icon: "triangle-alert", tone: "error", text: "server unreachable" },
	]);
	assert.deepEqual(at({ kind: "blocked", text: "Set a passphrase. Nothing syncs until then." }).items, [
		{ icon: "triangle-alert", tone: "warn", text: "Set a passphrase" },
	]);
});

test("a locked vault says so, and an error on top of it is still shown", () => {
	const locked = { icon: "lock", tone: "warn", text: "locked" };
	const v = at({ kind: "blocked", text: "Passphrase needed", locked: true });
	assert.deepEqual(v.items, [locked]);
	assert.equal(v.tooltip, "VaultSync: Passphrase needed · locked");
	assert.deepEqual(at({ kind: "error", text: "boom", locked: true }).items, [
		{ icon: "triangle-alert", tone: "error", text: "boom" },
		locked,
	]);
});

test("read-only and undecided conflicts are added after the state", () => {
	const v = at({ readOnly: true, pending: 2 });
	assert.deepEqual(labels(v), ["circle-check", "eye", "git-merge 2"]);
	assert.equal(v.tooltip, "VaultSync: up to date, seq 42 · encrypted · read-only · 2 to decide");
});
