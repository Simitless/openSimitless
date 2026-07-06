/**
 * Server-side plugin loading. Build-time model: plugins are npm workspace
 * packages listed here (self-hosters add their own to this list and to
 * package.json). Runtime/marketplace loading of untrusted plugins is a
 * later phase.
 */
import { PluginRegistry } from "@simitless/plugin-sdk";
import fieldNumber from "@simitless/field-number";
import fieldText from "@simitless/field-text";

export const registry = new PluginRegistry();

registry.register(fieldText);
registry.register(fieldNumber);
