// Run in a separate process with a DOM, without changing the app's dependencies.
// In a scratch directory with happy-dom@20.14.6, save a preload containing:
//   import { Window } from "happy-dom";
//   const window = new Window({ url: "https://quotes.example/" });
//   const { document, Event, HTMLInputElement } = window;
//   Object.assign(globalThis, { window, document, Event, HTMLInputElement, IS_REACT_ACT_ENVIRONMENT: true });
// Then run bun test --preload <preload> ./tests/form-conflicts.dom.tsx in app/v3.
import { expect, test } from "bun:test";
import { act } from "react";
import { createRoot } from "react-dom/client";
import { createMemoryStore } from "../src/data/memory-store.ts";
import { createApi } from "../src/server/api.ts";
import { api, setApiLocale } from "../src/ui/api.ts";
import { LocaleContext } from "../src/ui/i18n.tsx";
import { CustomerPage } from "../src/ui/pages/CustomerPage.tsx";
import { ItemPage } from "../src/ui/pages/ItemPage.tsx";
import { WriteContext } from "../src/ui/write.tsx";
import { sampleData } from "./support/seed.ts";

for (const collection of ["items", "customers"] as const) {
  test(`${collection}: a refresh must not lend its revision to an open form`, async () => {
    const origin = "https://quotes.example";
    const store = createMemoryStore(sampleData("en"));
    const handle = createApi(store, {
      allowedOrigins: new Set([origin]),
      access: () => ({ admitted: true, mayWrite: true }),
    });
    setApiLocale("en");
    const realFetch = globalThis.fetch;
    const writes: number[] = [];
    const bases: string[] = [];
    globalThis.fetch = (async (path: string, init?: RequestInit) => {
      const headers = new Headers(init?.headers);
      headers.set("origin", origin);
      const response = await handle(new Request(origin + path, { ...init, headers }));
      if (init?.method === "PUT") {
        writes.push(response.status);
        bases.push(JSON.parse(String(init.body)).baseRevision);
      }
      return response;
    }) as unknown as typeof fetch;
    const host = document.createElement("div");
    const root = createRoot(host);
    const id = collection === "items" ? "OSV-LAMPA-LED" : "C-0001";
    const path = `/api/${collection}/${id}`;
    const read = async () => (await fetch(path)).json();
    const render = async (key: string) => {
      const data = {
        settings: await api.settings(),
        categories: await api.categories(),
        items: await api.items(),
        customers: await api.customers(),
        quotes: [],
      };
      const props = { data, onChanged: async () => {} };
      await act(async () =>
        root.render(
          <LocaleContext.Provider value="en">
            <WriteContext.Provider value={true}>
              {collection === "items" ? (
                <ItemPage key={key} code={id} {...props} />
              ) : (
                <CustomerPage key={key} id={id} {...props} />
              )}
            </WriteContext.Provider>
          </LocaleContext.Provider>,
        ),
      );
    };
    const name = () => host.querySelector("input") as HTMLInputElement;
    const edit = async (value: string) => {
      await act(async () => {
        Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")?.set?.call(
          name(),
          value,
        );
        name().dispatchEvent(new Event("input", { bubbles: true }));
      });
    };
    const save = async () => {
      await act(async () => {
        host
          .querySelector("form")
          ?.dispatchEvent(new Event("submit", { bubbles: true, cancelable: true }));
      });
    };
    try {
      await render("open");
      await edit("Local edit");
      const original = await read();
      const other = await fetch(path, {
        method: "PUT",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          record: { ...original.value, name: "Other edit" },
          baseRevision: original.revision,
        }),
      });
      expect(other.status).toBe(200);
      const latest = await other.json();
      // Same component instance, fresh API data, as after records-changed.
      await render("open");
      expect(name().value).toBe("Local edit");
      await save();
      expect({ statuses: writes, name: (await read()).value.name }).toEqual({
        statuses: [200, 409],
        name: "Other edit",
      });
      expect(await read()).toEqual(latest);
      expect(name().value).toBe("Local edit");
      expect(host.textContent).toContain("Someone else saved");
      await save();
      expect(writes.at(-1)).toBe(409);
      expect(bases).toEqual([original.revision, original.revision, original.revision]);
      await render("fresh");
      expect(name().value).toBe("Other edit");
      let base = latest.revision;
      for (const value of ["Reconciled", "Second save"]) {
        await edit(value);
        await save();
        expect(writes.at(-1)).toBe(200);
        expect(bases.at(-1)).toBe(base);
        const saved = await read();
        expect(saved.value.name).toBe(value);
        base = saved.revision;
      }
    } finally {
      setApiLocale("cs");
      globalThis.fetch = realFetch;
      await act(async () => root.unmount());
      store.close();
    }
  });
}
