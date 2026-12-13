import assert from "assert/strict";
import { resolveAvailability } from "../lib/schema/approval";
import { analyzeHtmlForDuplicateSchemas } from "../lib/schema/duplicate-check";

const passed: string[] = [];

// 1. Tracked and in stock
assert.equal(
  resolveAvailability({ inventoryTracked: true, inventoryQty: 12, inventoryPolicy: "DENY" }),
  "https://schema.org/InStock"
);
passed.push("1. Inventory tracked + qty > 0 -> InStock");

// 2. Tracked and out of stock (DENY)
assert.equal(
  resolveAvailability({ inventoryTracked: true, inventoryQty: 0, inventoryPolicy: "DENY" }),
  "https://schema.org/OutOfStock"
);
passed.push("2. Inventory tracked + qty = 0 (DENY) -> OutOfStock");

// 2b. Tracked and out of stock (CONTINUE) -> BackOrder
assert.equal(
  resolveAvailability({ inventoryTracked: true, inventoryQty: 0, inventoryPolicy: "CONTINUE" }),
  "https://schema.org/BackOrder"
);
passed.push("3. Inventory tracked + qty = 0 (CONTINUE) -> BackOrder");

// 3. Inventory not tracked -> undefined (omitted)
assert.equal(
  resolveAvailability({ inventoryTracked: false, inventoryQty: 0, inStock: false }),
  undefined
);
passed.push("4. Inventory not tracked -> undefined (never guesses OutOfStock)");

// 4. Inventory information unavailable -> undefined (omitted)
assert.equal(
  resolveAvailability({ inventoryTracked: true, inventoryQty: null, inStock: null }),
  undefined
);
passed.push("5. Inventory unavailable (null qty) -> undefined (never guesses)");

// 5. Duplicate schema detection catches theme Product + Organization + price mismatch
const htmlWithThemeSchema = `
<html><head>
  <script type="application/ld+json">
    {"@context":"https://schema.org","@type":"Product","name":"Serum","offers":{"@type":"Offer","price":"999","priceCurrency":"INR"}}
  </script>
  <script type="application/ld+json">
    {"@context":"https://schema.org","@type":"Organization","name":"My Store"}
  </script>
  <script type="application/ld+json" data-source="ai-brand-os">
    {"@context":"https://schema.org","@type":"Product","name":"Serum"}
  </script>
</head></html>
`;
const dupReport = analyzeHtmlForDuplicateSchemas(
  htmlWithThemeSchema,
  "https://example.com/products/serum",
  799
);
assert.equal(dupReport.existingProductCount, 1);
assert.equal(dupReport.existingOrganizationCount, 1);
assert.equal(dupReport.hasAiBrandOsScript, true);
assert.equal(dupReport.duplicateSchemaDetected, true);
assert.ok(dupReport.notes.some((n) => n.includes("Price mismatch")));
passed.push("6. Duplicate schema detector flags theme Product/Organization & price mismatch while ignoring AI Brand OS tag");

// 6. Clean page with only AI Brand OS script reports no duplicate
const cleanHtml = `
<html><head>
  <script type="application/ld+json" data-source="ai-brand-os">
    {"@context":"https://schema.org","@type":"Product","name":"Serum"}
  </script>
</head></html>
`;
const cleanReport = analyzeHtmlForDuplicateSchemas(
  cleanHtml,
  "https://example.com/products/serum",
  799
);
assert.equal(cleanReport.duplicateSchemaDetected, false);
assert.equal(cleanReport.hasAiBrandOsScript, true);
passed.push("7. Clean page with only AI Brand OS script reports zero duplicates");

console.log("\n=== PUBLISHING & INVENTORY TEST RESULTS ===");
for (const line of passed) console.log("PASS:", line);
console.log(`Total: ${passed.length}/7 passed`);
