// Nothing leaves until the passphrase is set, not even after it is typed; then the server holds only ciphertext.
import { PASS, check, equal, expectNotice, expectOnPhone, linked, openSettings, phoneUnlocks, press, stats, syncNow, typePassphrase, vaultKey, withServer } from "../helpers.mjs";

const NOTE = "Private/salary.md", TEXT = "one hundred per month\n";

export default withServer(async (t, w) => {
	const o = await t.start(linked(w, { passphrase: "" }));
	await o.evaluate(`await app.vault.createFolder("Private"); await app.vault.create(${JSON.stringify(NOTE)}, ${JSON.stringify(TEXT)})`);
	await syncNow(o);
	await expectNotice(t, o, "only syncs encrypted");

	await openSettings(o);
	await typePassphrase(t, o, PASS);
	await t.sleep(3500); // longer than the pause before an automatic sync
	equal("key on the server before the button", await vaultKey(w.phone), null);
	equal("files on the server before the button", (await stats(w.phone)).files, 0);

	await press(t, o, "Set passphrase & sync");
	await t.until("files on the server", async () => (await stats(w.phone)).files >= 2, 20000);
	const { entries } = await w.server.rawChanges(w.server.tokens.b);
	check("the server lists no files", entries.length >= 2);
	for (const c of entries) {
		check(`readable name on the server: ${c.path}`, !/salary|Private|Welcome|\.md/i.test(c.path));
		const bytes = await w.server.rawBytes(w.server.tokens.b, c.path);
		check(`readable content on the server: ${c.path}`, !bytes.includes("one hundred"));
	}
	await phoneUnlocks(w.phone);
	await expectOnPhone(t, w.phone, NOTE, TEXT);
});
