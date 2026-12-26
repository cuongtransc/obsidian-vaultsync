// A note deleted on the phone comes back from the "Deleted files" dialog, on both devices.
import { command, expectOnLaptop, expectOnPhone, linked, phoneSeals, press, withServer } from "../helpers.mjs";

export default withServer(async (t, w) => {
	const { phone } = w;
	await phoneSeals(phone);
	await phone.edit("Recipes/pho.md", "beef, star anise\n");
	await phone.sync();
	const o = await t.start(linked(w));
	await expectOnLaptop(t, o, "Recipes/pho.md", "beef, star anise\n");
	await phone.delete("Recipes/pho.md");
	await phone.sync();
	await expectOnLaptop(t, o, "Recipes/pho.md", null);

	await command(o, "restore-deleted");
	await t.until("the deleted note in the list", () => o.evaluate('return !!document.querySelector(".modal")?.textContent.includes("Recipes/pho.md")'), 8000);
	await press(t, o, "Bring it back", ".modal");
	await expectOnLaptop(t, o, "Recipes/pho.md", "beef, star anise\n");
	await expectOnPhone(t, phone, "Recipes/pho.md", "beef, star anise\n");
});
