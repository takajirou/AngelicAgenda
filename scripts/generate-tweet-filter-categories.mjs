import { readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { resolve } from "node:path";

const root = fileURLToPath(new URL("../", import.meta.url));
const catalog = JSON.parse(
  readFileSync(resolve(root, "shared/tweet-filter-categories.json"), "utf8"),
);
const { groups, categories } = catalog;
for (const field of ["id", "swiftCase"]) {
  if (
    new Set(categories.map((category) => category[field])).size !==
    categories.length
  ) {
    throw new Error(`Duplicate category ${field}`);
  }
}
for (const category of categories) {
  if (
    !/^[a-z][a-z0-9_]{0,31}$/.test(category.id) ||
    !/^[a-z][A-Za-z0-9]*$/.test(category.swiftCase) ||
    !groups.some((group) => group.id === category.group) ||
    !category.subjectTerms.length ||
    !category.example
  ) {
    throw new Error(`Invalid category: ${category.id}`);
  }
}
const quote = JSON.stringify;
const swift = `// scripts/generate-tweet-filter-categories.mjsによる自動生成。変更時は共有カタログを編集してください。\nimport Foundation\n
enum TweetFilterGroup: String, CaseIterable, Identifiable {
${groups.map((group) => `    case ${group.id}`).join("\n")}
    var id: String { rawValue }
    var title: String {
        switch self {
${groups.map((group) => `        case .${group.id}: ${quote(group.title)}`).join("\n")}
        }
    }
    var categories: [TweetFilterCategory] { TweetFilterCategory.allCases.filter { $0.group == self } }
}

enum TweetFilterCategory: String, Codable, CaseIterable, Identifiable, Sendable {
${categories.map((category) => `    case ${category.swiftCase} = ${quote(category.id)}`).join("\n")}
    var id: String { rawValue }
    var title: String {
        switch self {
${categories.map((category) => `        case .${category.swiftCase}: ${quote(category.title)}`).join("\n")}
        }
    }
    var explanation: String {
        switch self {
${categories.map((category) => `        case .${category.swiftCase}: ${quote(category.explanation)}`).join("\n")}
        }
    }
    var group: TweetFilterGroup {
        switch self {
${categories.map((category) => `        case .${category.swiftCase}: .${category.group}`).join("\n")}
        }
    }
}
`;
const typescript = `// scripts/generate-tweet-filter-categories.mjsによる自動生成。変更時は共有カタログを編集してください。\nexport const tweetFilterCatalog = ${JSON.stringify(
  categories.map(({ swiftCase, ...category }) => category),
  null,
  2,
)} as const;\n\nexport type TweetFilterCategory = (typeof tweetFilterCatalog)[number]['id'];\nexport const tweetFilterCategories: readonly TweetFilterCategory[] = tweetFilterCatalog.map((category) => category.id);\n`;
const schemaPath = resolve(root, "backend/openapi.yaml");
const schema = readFileSync(schemaPath, "utf8").replace(
  /maxItems: \d+\n          uniqueItems: true\n          items:\n            type: string\n            enum: \[[^\]]*\]/g,
  `maxItems: ${categories.length}\n          uniqueItems: true\n          items:\n            type: string\n            enum: [${categories.map((category) => category.id).join(", ")}]`,
);
const outputs = [
  ["ios/AngelicAgenda/TweetFilters/TweetFilterCategory.generated.swift", swift],
  [
    "backend/src/tweet-filters/tweet-filter-categories.generated.ts",
    typescript,
  ],
  ["backend/openapi.yaml", schema],
];
let stale = false;
for (const [path, contents] of outputs) {
  const absolute = resolve(root, path);
  if (process.argv.includes("--check")) {
    if (readFileSync(absolute, "utf8") !== contents) {
      process.stderr.write(`Generated file is stale: ${path}\n`);
      stale = true;
    }
  } else {
    writeFileSync(absolute, contents);
  }
}
if (stale) process.exitCode = 1;
