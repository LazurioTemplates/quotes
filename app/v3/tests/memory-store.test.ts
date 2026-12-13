import { expect, test } from "bun:test";
import { createMemoryStore } from "../src/data/memory-store.ts";
import { storeContract } from "./store-contract.ts";
import { sampleData } from "./support/seed.ts";

storeContract("memory", async () => ({
  store: createMemoryStore(sampleData()),
  cleanup: () => {},
}));

test("the seed is detached from the published records", async () => {
  const seed = sampleData();
  const store = createMemoryStore(seed);
  try {
    const before = structuredClone(await store.settings());
    seed.settings.supplier.name = "Changed after opening";
    expect(await store.settings()).toEqual(before);
    expect((await store.draft()).records ?? []).toEqual([]);
  } finally {
    store.close();
  }
});
