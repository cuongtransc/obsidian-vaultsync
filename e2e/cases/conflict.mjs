// The same line changed on both sides: both versions stay, and the answer in the notice or the list is applied.
import { check, command, expectNotice, expectOnLaptop, expectOnPhone, laptopReads, linked, phoneSeals, press, settle, syncNow, withServer } from "../helpers.mjs";

const copies = (o) => o.evaluate('return app.vault.getFiles().map(f=>f.path).filter(p=>p.includes("laptop"))');

export default withServer(async (t, w) => {
	const { phone } = w;
	await phoneSeals(phone);
	for (const n of ["both.md", "mine.md"]) await phone.edit(n, "start\n");
	await phone.sync();
	const o = await t.start(linked(w));
	for (const n of ["both.md", "mine.md"]) await expectOnLaptop(t, o, n, "start\n");

	const clash = async (path) => {
		await settle(t);
		await phone.edit(path, "from the phone\n");
		await phone.sync();
		await o.evaluate(`await app.vault.modify(app.vault.getFileByPath("${path}"), "from the laptop\\n")`);
		await syncNow(o);
		await expectNotice(t, o, `${path} was changed on both sides`);
		const copy = await t.until("the copy", async () => (await copies(o))[0], 5000);
		const texts = [await laptopReads(o, path), await laptopReads(o, copy)].sort();
		check(`a version is missing: ${JSON.stringify(texts)}`, texts[0] === "from the laptop\n" && texts[1] === "from the phone\n");
	};

	await clash("both.md");
	await press(t, o, "Keep both edits", ".notice");
	await t.until("the copy is gone", async () => (await copies(o)).length === 0, 8000);
	const merged = await laptopReads(o, "both.md");
	check(`an edit was lost: ${merged}`, merged.includes("from the phone") && merged.includes("from the laptop"));
	await expectOnPhone(t, phone, "both.md", merged);

	await clash("mine.md");
	await command(o, "resolve-conflicts");
	await press(t, o, "Keep the version from laptop", ".modal");
	await expectOnPhone(t, phone, "mine.md", "from the laptop\n");
	await expectOnLaptop(t, o, "mine.md", "from the laptop\n");
	check("the copy stayed", (await copies(o)).length === 0);
});
