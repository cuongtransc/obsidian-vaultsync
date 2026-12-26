// Typing, renaming and deleting in Obsidian reach the phone by themselves; the phone's changes come back.
import { expectOnLaptop, expectOnPhone, laptopReads, linked, phoneSeals, settle, withServer } from "../helpers.mjs";

export default withServer(async (t, w) => {
	const { phone } = w;
	await phoneSeals(phone);
	await phone.edit("Trips/plan.md", "day one\n");
	await phone.sync();

	const o = await t.start(linked(w));
	await expectOnLaptop(t, o, "Trips/plan.md", "day one\n");

	await settle(t);
	await o.evaluate(`const f=app.vault.getFileByPath("Trips/plan.md"), leaf=app.workspace.getLeaf(false);
		await leaf.openFile(f); await leaf.setViewState({type:"markdown",state:{file:f.path,mode:"source"}});
		leaf.view.editor.replaceRange("day two\\n",{line:1,ch:0})`);
	await expectOnPhone(t, phone, "Trips/plan.md", "day one\nday two\n");

	await o.evaluate('await app.fileManager.renameFile(app.vault.getFileByPath("Trips/plan.md"), "Trips/japan.md")');
	await expectOnPhone(t, phone, "Trips/japan.md", "day one\nday two\n");
	await expectOnPhone(t, phone, "Trips/plan.md", null);

	await phone.edit("Trips/japan.md", "day one\nday two\nday three\n");
	await phone.rename("Trips/japan.md", "Trips/tokyo.md");
	await phone.edit("New/from-phone.md", "hello\n");
	await phone.sync();
	await expectOnLaptop(t, o, "Trips/tokyo.md", "day one\nday two\nday three\n");
	await expectOnLaptop(t, o, "Trips/japan.md", null);
	await expectOnLaptop(t, o, "New/from-phone.md", "hello\n");

	await settle(t);
	await o.evaluate('await app.vault.trash(app.vault.getFileByPath("New/from-phone.md"), false)');
	await expectOnPhone(t, phone, "New/from-phone.md", null);
	await phone.delete("Trips/tokyo.md");
	await phone.sync();
	await expectOnLaptop(t, o, "Trips/tokyo.md", null);
	if ((await laptopReads(o, "Welcome.md")) === null) throw new Error("an untouched note is gone");
});
