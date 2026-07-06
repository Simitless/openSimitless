/**
 * Client-side plugin loading — mirrors apps/server/src/plugins.ts.
 * Self-hosters adding a field-type addon register its client half here
 * (build-time model; runtime loading is a later phase).
 */
import { ClientPluginRegistry } from "@simitless/plugin-sdk/client";
import fieldNumberClient from "@simitless/field-number/client";
import fieldTextClient from "@simitless/field-text/client";

export const clientRegistry = new ClientPluginRegistry();

clientRegistry.register(fieldTextClient);
clientRegistry.register(fieldNumberClient);
