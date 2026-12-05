import type { DraftPanelInput } from "@lazurio/repository-db";
import type { IconName } from "design-system";
import { Alert, Button, Nav } from "design-system/react";
import type { ReactNode } from "react";
import type { Localized } from "../../i18n/locale.ts";
import { quotesBrand } from "../../instance/brand.ts";
import { countWord, useLocale, useT } from "../i18n.tsx";
import { href, type Route } from "../routes.ts";
import { useReadOnly } from "../write.tsx";

const NAV: { label: Localized; icon: IconName; route: Route; matches: Route["page"][] }[] = [
  {
    label: { cs: "Přehled", en: "Overview" },
    icon: "home-simple",
    route: { page: "overview" },
    matches: ["overview"],
  },
  {
    label: { cs: "Nabídky", en: "Quotes" },
    icon: "page",
    route: { page: "quotes", status: null },
    matches: ["quotes", "quote", "edit-quote", "new-quote"],
  },
  {
    label: { cs: "Ceník", en: "Price list" },
    icon: "folder",
    route: { page: "items", category: null },
    matches: ["items", "item", "new-item", "import"],
  },
  {
    label: { cs: "Zákazníci", en: "Customers" },
    icon: "group",
    route: { page: "customers" },
    matches: ["customers", "customer", "new-customer"],
  },
  {
    label: { cs: "Nastavení", en: "Settings" },
    icon: "settings",
    route: { page: "settings" },
    matches: ["settings"],
  },
  {
    label: { cs: "Koncept a publikování", en: "Draft & publish" },
    icon: "edit-pencil",
    route: { page: "draft" },
    matches: ["draft"],
  },
];

/** How many records the unpublished draft changes; null when there is no draft. */
function draftCount(draft: DraftPanelInput | null): number | null {
  if (!draft?.status) return null;
  const count = draft.records?.length ?? draft.status.dirtyPaths.length;
  return count > 0 ? count : null;
}

export function Layout({
  route,
  draft,
  children,
}: {
  route: Route;
  draft: DraftPanelInput | null;
  children: ReactNode;
}) {
  const t = useT();
  const locale = useLocale();
  const count = draftCount(draft);
  const readOnly = useReadOnly();
  return (
    <div className="shell ds-app">
      <aside className="sidebar ds-app__side">
        <a className="ds-app__mark" href={href({ page: "overview" })}>
          <span className="ds-app__mark-image quotes-stone" aria-hidden="true" />
          <span>
            <span className="ds-app__name">{t("Cenové nabídky", "Quotes")}</span>
            <span className="ds-app__org">{quotesBrand.organization}</span>
          </span>
        </a>
        <Nav
          label={t("Hlavní navigace", "Main navigation")}
          items={NAV.map((item) => ({
            href: href(item.route),
            label: t.of(item.label),
            icon: item.icon,
            current: item.matches.includes(route.page),
            ...(item.route.page === "draft" && count !== null ? { badge: String(count) } : {}),
          }))}
        />
      </aside>
      <main className="content-area ds-app__main">
        {count !== null && route.page !== "draft" && !readOnly ? (
          <Alert
            inline
            locale={locale}
            actions={
              <Button size="sm" href={href({ page: "draft" })}>
                {t("Zkontrolovat a publikovat", "Review and publish")}
              </Button>
            }
          >
            <p>
              {t.count(count, CHANGES)} {countWord(locale, count, WAITING)}
            </p>
          </Alert>
        ) : null}
        {readOnly ? (
          <Alert tone="warning" live="polite" locale={locale}>
            <p>
              {t(
                "Tato kopie Cenových nabídek je teď jen ke čtení: nabídky, ceník, zákazníky ani koncept tu změnit nejde.",
                "This copy of Quotes is read-only now: quotes, the price list, customers and the draft cannot be changed here.",
              )}
            </p>
          </Alert>
        ) : null}
        {children}
      </main>
    </div>
  );
}

const CHANGES = {
  cs: { one: "změna", few: "změny", many: "změn" },
  en: { one: "change", other: "changes" },
};

const WAITING = {
  cs: { one: "čeká na publikování.", few: "čekají na publikování.", many: "čeká na publikování." },
  en: { one: "is waiting to be published.", other: "are waiting to be published." },
};
