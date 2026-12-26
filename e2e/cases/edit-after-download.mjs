// A note edited, renamed or deleted right after it was downloaded: the change still goes up.
import { expectOnPhone, linked, phoneSeals, syncNow, withServer } from "../helpers.mjs";

export default withServer(async (t, w) => {
	const { phone } = w;
	await phoneSeals(phone);
	for (const n of ["a.md", "old-name.md", "unwanted.md"]) await phone.edit(n, "one\n");
	await phone.sync();
	const o = await t.start(linked(w));
	await t.until("the three notes", async () => { await syncNow(o); return o.evaluate('return ["a.md","old-name.md","unwanted.md"].every(p=>app.vault.getFileByPath(p))'); }, 15000);
	await o.evaluate(`const f=(p)=>app.vault.getFileByPath(p);
		await app.vault.modify(f("a.md"), "one\\ntwo\\n");
		await app.vault.rename(f("old-name.md"), "new-name.md");
		await app.vault.delete(f("unwanted.md"))`);
	await expectOnPhone(t, phone, "a.md", "one\ntwo\n");
	await expectOnPhone(t, phone, "new-name.md", "one\n");
	await expectOnPhone(t, phone, "old-name.md", null);
	await expectOnPhone(t, phone, "unwanted.md", null);
});
