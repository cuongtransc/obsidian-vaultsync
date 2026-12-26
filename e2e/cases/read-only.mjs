// A device switched to read-only in the settings still receives, sends nothing, and keeps a copy of what it puts back.
import { check, equal, expectNotice, expectOnLaptop, expectOnPhone, linked, openSettings, phoneReads, phoneSeals, settle, stats, syncNow, withServer } from "../helpers.mjs";

const mode = (o) => o.evaluate("return app.workspace.activeLeaf.view.getMode?.()");

export default withServer(async (t, w) => {
	const { phone } = w;
	await phoneSeals(phone);
	await phone.edit("shared.md", "v1\n");
	await phone.sync();
	const o = await t.start(linked(w));
	await expectOnLaptop(t, o, "shared.md", "v1\n");
	await expectOnPhone(t, phone, "Welcome.md", await o.evaluate('return await app.vault.adapter.read("Welcome.md")'));

	await openSettings(o);
	await t.until("read-only switch", () => o.evaluate(`const s=[...document.querySelectorAll(".setting-item")].find(e=>e.querySelector(".setting-item-name")?.textContent==="Read-only device");
		s?.querySelector(".checkbox-container").click(); return !!s`), 8000);
	await expectNotice(t, o, "read-only now");
	await o.evaluate('app.setting.close(); await app.workspace.getLeaf(false).openFile(app.vault.getFileByPath("shared.md"), {state:{mode:"source"}})');
	await t.until("reading view", async () => (await mode(o)) === "preview", 5000);

	await settle(t);
	const { seq } = await stats(phone);
	await o.evaluate('await app.vault.modify(app.vault.getFileByPath("shared.md"), "changed here\\n"); await app.vault.create("local.md", "only here\\n")');
	await expectOnLaptop(t, o, "shared.md", "v1\n");
	const kept = await o.evaluate('const out=[]; for (const f of app.vault.getFiles()) if (f.path!=="shared.md" && (await app.vault.adapter.read(f.path))==="changed here\\n") out.push(f.path); return out');
	equal("copies of the change that was put back", kept.length, 1);
	await syncNow(o);
	await t.sleep(1000);
	equal("server changes from a read-only device", (await stats(phone)).seq, seq);

	await phone.edit("shared.md", "v2\n");
	await phone.sync();
	await expectOnLaptop(t, o, "shared.md", "v2\n");
	await phone.sync();
	check("a local note reached the phone", (await phoneReads(phone, "local.md")) === null);
});
