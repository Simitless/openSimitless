/**
 * Server-side plugin loading. Build-time model: plugins are npm workspace
 * packages listed here (self-hosters add their own to this list and to
 * package.json). Runtime/marketplace loading of untrusted plugins is a
 * later phase.
 */
import { PluginRegistry } from "@simitless/plugin-sdk";
import fieldBoolean from "@simitless/field-boolean";
import fieldColor from "@simitless/field-color";
import fieldDatetime from "@simitless/field-datetime";
import fieldDuration from "@simitless/field-duration";
import fieldEmail from "@simitless/field-email";
import fieldMoney from "@simitless/field-money";
import fieldNumber from "@simitless/field-number";
import fieldRating from "@simitless/field-rating";
import fieldSelect from "@simitless/field-select";
import fieldTags from "@simitless/field-tags";
import fieldText from "@simitless/field-text";
import fieldTextblock from "@simitless/field-textblock";
import fieldUrl from "@simitless/field-url";

export const registry = new PluginRegistry();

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
  registry.register(plugin);
}
