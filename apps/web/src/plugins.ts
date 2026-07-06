/**
 * Client-side plugin loading — mirrors apps/server/src/plugins.ts.
 * Self-hosters adding a field-type addon register its client half here
 * (build-time model; runtime loading is a later phase).
 */
import { ClientPluginRegistry } from "@simitless/plugin-sdk/client";
import fieldBoolean from "@simitless/field-boolean/client";
import fieldColor from "@simitless/field-color/client";
import fieldDatetime from "@simitless/field-datetime/client";
import fieldDuration from "@simitless/field-duration/client";
import fieldEmail from "@simitless/field-email/client";
import fieldMoney from "@simitless/field-money/client";
import fieldNumber from "@simitless/field-number/client";
import fieldRating from "@simitless/field-rating/client";
import fieldSelect from "@simitless/field-select/client";
import fieldTags from "@simitless/field-tags/client";
import fieldText from "@simitless/field-text/client";
import fieldTextblock from "@simitless/field-textblock/client";
import fieldUrl from "@simitless/field-url/client";

export const clientRegistry = new ClientPluginRegistry();

for (const plugin of [
  fieldText,
  fieldTextblock,
  fieldNumber,
  fieldEmail,
  fieldUrl,
  fieldBoolean,
  fieldDatetime,
  fieldDuration,
  fieldSelect,
  fieldTags,
  fieldRating,
  fieldMoney,
  fieldColor,
]) {
  clientRegistry.register(plugin);
}
