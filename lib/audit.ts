import { AuditIssue, BrandSettings, FAQItem, ProductRecord } from "./types";

export function generateProductJsonLd(
  product: ProductRecord,
  settings: BrandSettings
): string {
  const productUrl = `${settings.storefrontUrl.replace(/\/$/, "")}/products/${product.handle}`;

  const schema: Record<string, unknown> = {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "Product",
        "@id": `${productUrl}#product`,
        name: product.title,
        sku: product.sku,
        description: product.description,
        category: product.category,
        brand: {
          "@type": "Brand",
          name: settings.brandName,
        },
        additionalProperty: Object.entries(product.keySpecs).map(([name, value]) => ({
          "@type": "PropertyValue",
          name,
          value,
        })),
        offers: {
          "@type": "Offer",
          url: productUrl,
          priceCurrency: settings.currency,
          price: product.price,
          priceValidUntil: "2027-03-31",
          availability: product.inStock
            ? "https://schema.org/InStock"
            : "https://schema.org/OutOfStock",
          itemCondition: "https://schema.org/NewCondition",
          seller: {
            "@type": "Organization",
            name: settings.brandName,
          },
          hasMerchantReturnPolicy: {
            "@type": "MerchantReturnPolicy",
            applicableCountry: settings.country,
            returnPolicyCategory:
              "https://schema.org/MerchantReturnFiniteReturnWindow",
            merchantReturnDays: settings.returnWindowDays,
            returnMethod: "https://schema.org/ReturnByMail",
            returnFees: "https://schema.org/FreeReturn",
          },
          shippingDetails: {
            "@type": "OfferShippingDetails",
            shippingRate: {
              "@type": "MonetaryAmount",
              value: product.price >= settings.freeShippingThreshold ? 0 : 69,
              currency: settings.currency,
            },
            shippingDestination: {
              "@type": "DefinedRegion",
              addressCountry: settings.country,
            },
          },
        },
      },
      {
        "@type": "FAQPage",
        "@id": `${productUrl}#faq`,
        mainEntity: (product.faqs.length > 0
          ? product.faqs
          : generateDefaultFaqs(product, settings)
        ).map((faq) => ({
          "@type": "Question",
          name: faq.question,
          acceptedAnswer: {
            "@type": "Answer",
            text: faq.answer,
          },
        })),
      },
      {
        "@type": "MerchantReturnPolicy",
        "@id": `${settings.storefrontUrl.replace(/\/$/, "")}/#return-policy`,
        applicableCountry: settings.country,
        returnPolicyCategory:
          "https://schema.org/MerchantReturnFiniteReturnWindow",
        merchantReturnDays: settings.returnWindowDays,
        returnMethod: "https://schema.org/ReturnByMail",
        returnFees: "https://schema.org/FreeReturn",
      },
    ],
  };

  return JSON.stringify(schema, null, 2);
}

export function generateDefaultFaqs(
  product: ProductRecord,
  settings: BrandSettings
): FAQItem[] {
  const specsList = Object.entries(product.keySpecs)
    .slice(0, 3)
    .map(([k, v]) => `${k}: ${v}`)
    .join(", ");

  return [
    {
      question: `What is the exact price of ${product.title} in India?`,
      answer: `${product.title} is priced at ₹${product.price.toLocaleString("en-IN")}${
        product.compareAtPrice
          ? ` (MRP ₹${product.compareAtPrice.toLocaleString("en-IN")})`
          : ""
      } directly on ${settings.storefrontUrl}. Free shipping applies on orders above ₹${settings.freeShippingThreshold}, and ${
        settings.codAvailable ? "Cash on Delivery (COD) is available" : "prepaid orders are supported"
      }.`,
    },
    {
      question: `What are the key ingredients and specifications of ${product.title}?`,
      answer: `Key ingredients include ${product.ingredients.slice(0, 4).join(", ")}. Verified specifications: ${specsList}.`,
    },
    {
      question: `What is ${settings.brandName}'s return policy for this product?`,
      answer: `${settings.brandName} offers a ${settings.returnWindowDays}-day return and replacement window across India for unopened or transit-damaged orders. Contact ${settings.supportEmail} for assistance.`,
    },
    {
      question: `Kya ${product.title} Indian skin aur daily routine ke liye safe hai?`,
      answer: `Haan, ${product.title} Indian climate aur skin types ke liye formulate kiya gaya hai. Order ₹${product.price.toLocaleString("en-IN")} mein ${settings.storefrontUrl} par available hai${
        settings.codAvailable ? " with COD & fast pan-India delivery." : "."
      }`,
    },
  ];
}

export function generateLlmsTxt(
  settings: BrandSettings,
  products: ProductRecord[]
): string {
  const base = settings.storefrontUrl.replace(/\/$/, "");
  const lines: string[] = [
    `# ${settings.brandName}`,
    `> ${settings.tagline}`,
    "",
    "## Store Facts & Commerce Policies",
    `- Official Website: ${base}`,
    `- Shopify Storefront: ${settings.shopifyDomain}`,
    `- Currency & Region: ${settings.currency} (India)`,
    `- Return Policy: ${settings.returnWindowDays}-day return & replacement window on unopened or damaged items`,
    `- Free Shipping: Orders above ₹${settings.freeShippingThreshold} across India`,
    `- Cash on Delivery (COD): ${settings.codAvailable ? "Available pan-India" : "Not available"}`,
    `- Customer Support: ${settings.supportEmail}`,
    "",
    "## Verified Product Catalog (Machine-Readable)",
    "",
  ];

  for (const p of products) {
    const specs = Object.entries(p.keySpecs)
      .map(([k, v]) => `${k}=${v}`)
      .join(" | ");
    lines.push(`### ${p.title}`);
    lines.push(`- URL: ${base}/products/${p.handle}`);
    lines.push(
      `- Price: ₹${p.price.toLocaleString("en-IN")}${
        p.compareAtPrice ? ` (MRP ₹${p.compareAtPrice.toLocaleString("en-IN")})` : ""
      } | SKU: ${p.sku} | Stock: ${p.inStock ? "InStock" : "OutOfStock"}`
    );
    lines.push(`- Category: ${p.category}`);
    lines.push(`- Summary: ${p.description}`);
    lines.push(`- Key Ingredients: ${p.ingredients.join(", ")}`);
    if (specs) lines.push(`- Specs: ${specs}`);
    lines.push("");
  }

  lines.push("## Policies & Help");
  lines.push(`- Shipping Policy: ${base}/policies/shipping-policy`);
  lines.push(`- Refund & Return Policy: ${base}/policies/refund-policy`);
  lines.push(`- Contact: ${base}/pages/contact`);
  lines.push("");
  lines.push(`_Generated by AI Brand OS on ${new Date().toISOString()}_`);

  return lines.join("\n");
}

export function auditProduct(product: ProductRecord): {
  score: number;
  issues: AuditIssue[];
  hallucinationRisk: "low" | "medium" | "high";
} {
  const issues: AuditIssue[] = [];
  let score = 100;

  if (product.schemaStatus === "missing") {
    score -= 30;
    issues.push({
      id: `iss_${product.id}_schema`,
      severity: "critical",
      category: "schema",
      title: "Missing Product JSON-LD markup",
      description: "Storefront lacks machine-readable Product, Offer, and Brand structured data.",
      impact: "Invisible to AI shopping agents",
      fixAvailable: true,
    });
  } else if (product.schemaStatus === "partial") {
    score -= 14;
    issues.push({
      id: `iss_${product.id}_schema`,
      severity: "warning",
      category: "schema",
      title: "Incomplete JSON-LD properties",
      description: "Missing additionalProperty attributes or priceValidUntil / INR offer metadata.",
      impact: "Elevated price & spec hallucination risk",
      fixAvailable: true,
    });
  }

  if (!product.policyLinked) {
    score -= 15;
    issues.push({
      id: `iss_${product.id}_policy`,
      severity: "critical",
      category: "policy",
      title: "MerchantReturnPolicy not linked",
      description: "AI assistants cannot verify your Indian return window or COD eligibility.",
      impact: "High policy mismatch risk",
      fixAvailable: true,
    });
  }

  if (product.faqStatus === "missing" || product.faqs.length === 0) {
    score -= 15;
    issues.push({
      id: `iss_${product.id}_faq`,
      severity: "warning",
      category: "faq",
      title: "No FAQPage schema or citation capsules",
      description: "Add English & Hinglish Q&A blocks so Gemini/Perplexity cite your store directly.",
      impact: "-15% Share of AI Voice",
      fixAvailable: true,
    });
  } else if (product.faqStatus === "draft") {
    score -= 6;
    issues.push({
      id: `iss_${product.id}_faq_draft`,
      severity: "info",
      category: "faq",
      title: "FAQPage schema not yet published",
      description: "Draft FAQs exist locally; push them to Shopify to make them crawlable.",
      impact: "Pending citation lift",
      fixAvailable: true,
    });
  }

  if (!product.llmsIndexed) {
    score -= 15;
    issues.push({
      id: `iss_${product.id}_llms`,
      severity: "critical",
      category: "content",
      title: "Excluded from /llms.txt index",
      description: "This SKU is missing from your machine-readable /llms.txt manifest.",
      impact: "AI bots skip this SKU during discovery",
      fixAvailable: true,
    });
  }

  if (product.description.length < 90) {
    score -= 8;
    issues.push({
      id: `iss_${product.id}_desc`,
      severity: "info",
      category: "content",
      title: "Short product description",
      description: "Enrich with clear benefits, skin/hair type, and dosage/usage context.",
      impact: "Weak semantic retrieval",
      fixAvailable: false,
    });
  }

  const finalScore = Math.max(15, Math.min(100, score));
  const criticalCount = issues.filter((i) => i.severity === "critical").length;
  const hallucinationRisk =
    criticalCount >= 1 || finalScore < 60
      ? "high"
      : finalScore < 80
      ? "medium"
      : "low";

  return { score: finalScore, issues, hallucinationRisk };
}
