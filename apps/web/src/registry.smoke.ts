// Smoke check (run via tsx): all plugin manifests load and register without
// duplicate kinds; prints the registered view/field kind inventory.
import { clientRegistry } from "./plugins";

const views = clientRegistry
  .listViews()
  .map((view) => view.kind)
  .sort();
console.log(`VIEWS(${views.length}): ${views.join(", ")}`);
