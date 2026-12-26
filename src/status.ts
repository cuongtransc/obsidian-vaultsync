// SPDX-License-Identifier: MIT

import { t } from "./i18n";

/** As much of a status as the bar shows. The rest is in its tooltip and in the settings. */
const BAR_MAX = 48;

/**
 * The status bar's version of a status message.
 *
 * Messages are written for a notice: a sentence saying what is wrong and a
 * second saying what to do. The bar is one line shared with every other plugin,
 * so it shows the first sentence only, cut at a word when even that is long.
 */
export function barText(text: string, max = BAR_MAX): string {
	// A sentence ends at a full stop followed by a space; "1.5s" and "a.b.md" do not.
	const first = text.split(/(?<=[.!?])\s+/)[0] ?? "";
	const sentence = first.length < text.length ? first.replace(/[.!?]+$/, "") : first;
	if (sentence.length <= max) return sentence;
	const cut = sentence.slice(0, max - 1);
	const atWord = cut.lastIndexOf(" ");
	return `${(atWord > max / 2 ? cut.slice(0, atWord) : cut).replace(/[\s,;:]+$/, "")}…`;
}

/** What a status is about, whatever its words are: this picks the icon. */
export type StatusKind = "ok" | "busy" | "off" | "blocked" | "error";

export interface StatusState {
	kind: StatusKind;
	/** The whole message, for the tooltip. */
	text: string;
	/** What the bar says instead of `text`, when the icon already says part of it. */
	short?: string;
	locked: boolean;
	encrypted: boolean;
	readOnly: boolean;
	/** Conflicts waiting for a decision. */
	pending: number;
}

export interface StatusItem {
	/** A Lucide icon that ships with Obsidian. */
	icon: string;
	/** Shown beside the icon; absent when the icon is enough. */
	text?: string;
	tone?: "warn" | "error" | "busy";
}

function stateItem(s: StatusState): StatusItem {
	switch (s.kind) {
		case "ok":
			return { icon: "circle-check" };
		case "busy":
			return { icon: "refresh-cw", tone: "busy" };
		case "off":
			return { icon: "cloud-off" };
		case "blocked":
			return { icon: "triangle-alert", tone: "warn", text: barText(s.short ?? s.text) };
		case "error":
			return { icon: "triangle-alert", tone: "error", text: barText(s.short ?? s.text) };
	}
}

/**
 * What the status bar shows. A vault in order is one icon; words appear only
 * where somebody has to act. The tooltip always has everything in words, so no
 * icon has to be guessed at.
 */
export function statusView(s: StatusState): { items: StatusItem[]; tooltip: string } {
	const words = [`${t("status.prefix")}: ${s.text}`];
	const items: StatusItem[] = [];
	// Locked explains every state but an error, so it stands in for them.
	if (!s.locked || s.kind === "error") items.push(stateItem(s));
	if (s.locked) {
		items.push({ icon: "lock", tone: "warn", text: t("status.lockedShort") });
		words.push(t("status.lockedShort"));
	} else if (s.encrypted) {
		words.push(t("status.encrypted"));
	}
	if (s.readOnly) {
		items.push({ icon: "eye" });
		words.push(t("status.readOnly"));
	}
	if (s.pending > 0) {
		items.push({ icon: "git-merge", tone: "warn", text: String(s.pending) });
		words.push(t("conflict.pending", { count: s.pending }));
	}
	return { items, tooltip: words.join(" · ") };
}
