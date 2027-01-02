/**
 * Server-side plugin loading. Build-time model: plugins are npm workspace
 * packages listed here (self-hosters add their own to this list and to
 * package.json). Runtime/marketplace loading of untrusted plugins is a
 * later phase.
 */

import connectorAirtable from "@simitless/connector-airtable";
import connectorHubspot from "@simitless/connector-hubspot";
import connectorHttp from "@simitless/connector-http";
import connectorNotion from "@simitless/connector-notion";
import docTemplates from "@simitless/doc-templates";
import emailSmtp from "@simitless/email-smtp";
import { geoIpHttpManifest } from "@simitless/geoip-http";
import { geoIpMaxmindManifest } from "@simitless/geoip-maxmind";
import exporters from "@simitless/exporters";
import fieldBarcode from "@simitless/field-barcode";
import fieldBoolean from "@simitless/field-boolean";
import fieldCalculation, { registerFormulaFunctions } from "@simitless/field-calculation";
import fieldColor from "@simitless/field-color";
import fieldDatetime from "@simitless/field-datetime";
import fieldDuration from "@simitless/field-duration";
import fieldEmail from "@simitless/field-email";
import fieldEnrichment from "@simitless/field-enrichment";
import fieldFiles from "@simitless/field-files";
import fieldGeo from "@simitless/field-geo";
import fieldPlan from "@simitless/field-plan";
import fieldLines from "@simitless/field-lines";
import fieldIdentifier from "@simitless/field-identifier";
import fieldMoney from "@simitless/field-money";
import fieldNumber from "@simitless/field-number";
import fieldOrder from "@simitless/field-order";
import fieldPostal from "@simitless/field-postal";
import fieldRating from "@simitless/field-rating";
import fieldRelation from "@simitless/field-relation";
import fieldRichtext from "@simitless/field-richtext";
import fieldSelect from "@simitless/field-select";
import fieldSlider from "@simitless/field-slider";
import fieldTags from "@simitless/field-tags";
import fieldText from "@simitless/field-text";
import fieldTextblock from "@simitless/field-textblock";
import fieldTimezone from "@simitless/field-timezone";
import fieldUrl from "@simitless/field-url";
import fieldUser from "@simitless/field-user";
import fieldVotes from "@simitless/field-votes";
import fieldWeb from "@simitless/field-web";
import { PluginRegistry } from "@simitless/plugin-sdk";
import { env } from "./config";
import workflowActions from "@simitless/workflow-actions";
import workflowTriggers from "@simitless/workflow-triggers";

export const registry = new PluginRegistry();

registry.register(exporters);
registry.register(workflowActions);
registry.register(workflowTriggers);
registry.register(connectorHttp);
registry.register(connectorAirtable);
registry.register(connectorHubspot);
registry.register(connectorNotion);
registry.register(docTemplates);
registry.register(emailSmtp);

/**
 * B59 — only the GeoIP provider the deployment asked for.
 *
 * Both are registered by *configuration* rather than unconditionally, unlike
 * every other plugin here, because they are not alternatives in the way two
 * field kinds are: turning one on decides whether users' IP addresses leave
 * the building. Registering neither — the default — means no lookup happens,
 * and `lookupIp` says so.
 */
if (env.GEOIP_PROVIDER === "maxmind") {
  registry.register(geoIpMaxmindManifest({ databasePath: env.GEOIP_MAXMIND_DB }));
} else if (env.GEOIP_PROVIDER === "http") {
  registry.register(geoIpHttpManifest({ url: env.GEOIP_URL, token: env.GEOIP_TOKEN || undefined }));
}

for (const plugin of [
  fieldText,
  fieldTextblock,
  fieldNumber,
  fieldEmail,
  fieldEnrichment,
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
  registry.register(plugin);
}

/**
 * Formula functions contributed by plugins (`PluginManifest.functions`) are
 * pushed into the calculation plugin's library once every manifest is loaded,
 * so an addon can ship domain functions — accounting, GIS, scientific — without
 * editing core. Registration throws on a name collision, which fails boot
 * loudly rather than silently changing what `sum()` means in existing apps.
 */
registerFormulaFunctions(registry.listFunctions());
