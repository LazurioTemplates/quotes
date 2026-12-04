import type { StartStep } from "design-system";
import source from "../../../../docs/getting-started.json";
import type { Locale } from "../i18n/locale.ts";
import type { AppData } from "./App.tsx";
import { href, type Route } from "./routes.ts";

/**
 * Getting started on the overview: the steps of docs/getting-started.json,
 * each done by the data. The agent walks the person through the same steps
 * after an adoption (docs/adoption.md).
 */
type Words = { title: string; text: string; action?: string; prompt?: string };
type Entry = { id: string; page?: Route["page"]; cs: Words; en: Words };

/** The empty start's placeholders (`REPLACE-WITH-…`). */
const PLACEHOLDER = /^REPLACE-WITH-/;

export function doneSteps(data: AppData): Record<string, boolean> {
  const supplier = data.settings.value.supplier;
  return {
    company: !PLACEHOLDER.test(supplier.name) && !PLACEHOLDER.test(supplier.company_id ?? ""),
    items: data.items.length > 0,
    customers: data.customers.length > 0,
    quote: data.quotes.length > 0,
    mail: data.quotes.some((entry) => entry.value.status !== "draft"),
  };
}

const ROUTES: Partial<Record<Route["page"], Route>> = {
  settings: { page: "settings" },
  import: { page: "import" },
  customers: { page: "customers" },
  "new-quote": { page: "new-quote" },
};

export function startSteps(data: AppData, locale: Locale): StartStep[] {
  const done = doneSteps(data);
  return (source.steps as Entry[]).map((entry) => {
    const words = entry[locale];
    const route = entry.page ? ROUTES[entry.page] : undefined;
    return {
      id: entry.id,
      title: words.title,
      text: words.text,
      done: done[entry.id] ?? false,
      ...(route && words.action ? { action: { label: words.action, href: href(route) } } : {}),
      ...(words.prompt ? { prompt: words.prompt } : {}),
    };
  });
}
