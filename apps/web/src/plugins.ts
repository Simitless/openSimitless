/**
 * Client-side plugin loading — mirrors apps/server/src/plugins.ts.
 * Self-hosters adding a field-type addon register its client half here
 * (build-time model; runtime loading is a later phase).
 */
import { ClientPluginRegistry } from "@simitless/plugin-sdk/client";
import fieldBarcode from "@simitless/field-barcode/client";
import fieldBoolean from "@simitless/field-boolean/client";
import fieldFiles from "@simitless/field-files/client";
import fieldGeo from "@simitless/field-geo/client";
import fieldPlan from "@simitless/field-plan/client";
import fieldLines from "@simitless/field-lines/client";
import fieldIdentifier from "@simitless/field-identifier/client";
import fieldOrder from "@simitless/field-order/client";
import fieldPostal from "@simitless/field-postal/client";
import fieldRelation from "@simitless/field-relation/client";
import fieldRichtext from "@simitless/field-richtext/client";
import fieldSlider from "@simitless/field-slider/client";
import fieldTimezone from "@simitless/field-timezone/client";
import fieldUser from "@simitless/field-user/client";
import fieldVotes from "@simitless/field-votes/client";
import fieldWeb from "@simitless/field-web/client";
import importerCsv from "@simitless/importer-csv/client";
import importerExcel from "@simitless/importer-excel/client";
import fieldCalculation from "@simitless/field-calculation/client";
import fieldColor from "@simitless/field-color/client";
import fieldDatetime from "@simitless/field-datetime/client";
import fieldDuration from "@simitless/field-duration/client";
import fieldEmail from "@simitless/field-email/client";
import fieldEnrichment from "@simitless/field-enrichment/client";
import fieldMoney from "@simitless/field-money/client";
import fieldNumber from "@simitless/field-number/client";
import fieldRating from "@simitless/field-rating/client";
import fieldSelect from "@simitless/field-select/client";
import fieldTags from "@simitless/field-tags/client";
import fieldText from "@simitless/field-text/client";
import fieldTextblock from "@simitless/field-textblock/client";
import fieldUrl from "@simitless/field-url/client";
import viewAgenda from "@simitless/view-agenda/client";
import viewCalendar from "@simitless/view-calendar/client";
import viewCards from "@simitless/view-cards/client";
import viewDiscussion from "@simitless/view-discussion/client";
import viewGallery from "@simitless/view-gallery/client";
import viewGantt from "@simitless/view-gantt/client";
import viewKanban from "@simitless/view-kanban/client";
import viewLists from "@simitless/view-lists/client";
import viewMap from "@simitless/view-map/client";
import viewMedia from "@simitless/view-media/client";
import viewCompare from "@simitless/view-compare/client";
import viewMatrix from "@simitless/view-matrix/client";
import viewPivot from "@simitless/view-pivot/client";
import viewTableh from "@simitless/view-tableh/client";
import viewSingleton from "@simitless/view-singleton/client";
import viewTree from "@simitless/view-tree/client";
import appViews from "@simitless/app-views/client";
import { commercialClientPlugins } from "@commercial";

export const clientRegistry = new ClientPluginRegistry();

clientRegistry.register(viewCards);
clientRegistry.register(viewKanban);
clientRegistry.register(viewCalendar);
clientRegistry.register(viewAgenda);
clientRegistry.register(viewLists);
clientRegistry.register(viewGallery);
clientRegistry.register(viewCompare);
clientRegistry.register(viewMatrix);
clientRegistry.register(viewPivot);
clientRegistry.register(viewTableh);
clientRegistry.register(viewMedia);
clientRegistry.register(viewSingleton);
clientRegistry.register(viewTree);
clientRegistry.register(viewMap);
clientRegistry.register(viewDiscussion);
clientRegistry.register(viewGantt);
clientRegistry.register(appViews);
clientRegistry.register(importerCsv);
clientRegistry.register(importerExcel);

// Commercial client plugins (M47) — empty in the open build.
for (const manifest of commercialClientPlugins) {
  clientRegistry.register(manifest);
}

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
  fieldCalculation,
  fieldEnrichment,
  fieldGeo,
  fieldPlan,
  fieldLines,
  fieldFiles,
  fieldBarcode,
  fieldRelation,
  fieldUser,
  fieldIdentifier,
  fieldOrder,
  fieldPostal,
  fieldRichtext,
  fieldSlider,
  fieldTimezone,
  fieldVotes,
  fieldWeb,
]) {
  clientRegistry.register(plugin);
}
