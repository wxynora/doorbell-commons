import { pushLog } from "../engine.js";
import { withFarmMutationScope } from "../farm-mutation-scope.js";
import { getFarm, save } from "../store.js";
import { titleById } from "../titles.js";

export const ANNUAL_TITLE_ID = "annual_2026";

/** Owning the title is the receipt: claiming it again changes nothing. */
export function claimAnnualTitle(farmId) {
  return withFarmMutationScope(() => {
    const farm = getFarm(farmId), title = titleById(ANNUAL_TITLE_ID);
    const owned = farm.titles ?? [];
    if (owned.includes(title.id)) return { granted: false, title: title.name };
    farm.titles = [...owned, title.id];
    pushLog(farm, `🎖️ 解锁称号「${title.name}」——可让 ${farm.humanName || "伴侣"} 帮你佩戴`);
    save();
    return { granted: true, title: title.name };
  });
}
