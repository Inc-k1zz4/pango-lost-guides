import { writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { generateAllLevels } from "../src/puzzle/generator.js";
import { countSolutions } from "../src/puzzle/solver.js";
import { validateRegions } from "../src/puzzle/validator.js";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const levels = generateAllLevels(100);

for (const level of levels) {
  const regions = validateRegions(level.regions);
  if (!regions.ok) throw new Error(`Level ${level.id}: ${regions.reason}`);
  const count = countSolutions(level.regions, 2);
  if (count !== 1) throw new Error(`Level ${level.id} solutionCount=${count}`);
}

const baked = levels.map(({ id, size, regions }) => ({ id, size, regions }));
const out = `/** Auto-generated unique-solution puzzle dataset. Do not edit by hand. */
export const LEVELS = ${JSON.stringify(baked)};
`;
writeFileSync(join(root, "src/levels/levels.js"), out);
console.log(`Wrote ${baked.length} verified unique levels.`);
for (const level of levels) {
  console.log(`L${level.id} ${level.size}x${level.size} attempts=${level.attempts}`);
}
