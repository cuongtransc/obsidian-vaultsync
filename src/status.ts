// SPDX-License-Identifier: MIT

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
