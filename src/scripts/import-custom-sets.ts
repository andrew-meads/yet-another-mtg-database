import "dotenv/config";
import fs from "fs";
import path from "path";
import mongoose from "mongoose";
import { Command } from "commander";
import { UserModel } from "@/db/schema";
import { iconImageNames, referencedImageNames, validateImportFile } from "@/lib/customSets/schema";
import { storeCustomImage } from "@/lib/server/customSets/customImages";
import { applyImport, planImport } from "@/lib/server/customSets/importCustomSets";
import { ImportPlan } from "@/types/CustomSet";

const program = new Command();
program
  .name("import-custom-sets")
  .description(
    "Import (or re-import) custom sets from a data file. Image filenames in the file are resolved relative to it. Prints the plan; pass --yes to apply it."
  )
  .version("1.0.0")
  .argument("<file>", "Path to the custom-set data file (.json)")
  .requiredOption("-o, --owner <email>", "Email of the whitelisted user who will own the sets")
  .option("-y, --yes", "Apply the import (default: dry run only)", false)
  .option("--no-scryfall-check", "Skip asking Scryfall whether new set codes are taken")
  .parse(process.argv);

const options = program.opts<{ owner: string; yes: boolean; scryfallCheck: boolean }>();

const mongoDbUri = process.env.MONGO_DB_URI;
if (!mongoDbUri) {
  throw new Error("MONGO_DB_URI environment variable is not defined");
}

function printPlan(plan: ImportPlan) {
  for (const s of plan.sets) {
    console.log(
      `Set ${s.code.toUpperCase()} "${s.name}": ${s.status === "new" ? "new" : "update"}`
    );
  }
  const list = (label: string, cards: ImportPlan["added"]) => {
    if (cards.length === 0) return;
    console.log(`${label} (${cards.length}):`);
    cards.forEach((c) => console.log(`  ${c.set.toUpperCase()} #${c.collector_number} ${c.name}`));
  };
  list("New cards", plan.added);
  list("Updated cards", plan.updated);
  list("Removed cards", plan.removed);
  plan.warnings.forEach((w) => console.warn(`WARNING ${w.path}: ${w.message}`));
  plan.errors.forEach((e) => console.error(`ERROR ${e.path}: ${e.message}`));
}

async function run() {
  const filePath = path.resolve(program.args[0]);
  const baseDir = path.dirname(filePath);
  const raw = JSON.parse(fs.readFileSync(filePath, "utf8"));

  // Every file the data file references, if it exists next to it.
  const local = validateImportFile(raw);
  const referenced = local.file ? referencedImageNames(local.file) : [];
  const present = referenced.filter((name) => fs.existsSync(path.join(baseDir, name)));

  await mongoose.connect(mongoDbUri!);
  try {
    const owner = await UserModel.findOne({ emailAddress: options.owner }).lean();
    if (!owner) throw new Error(`No whitelisted user ${options.owner}`);
    const ownerId = owner._id.toString();

    const plan = await planImport(raw, {
      ownerId,
      fileNames: present,
      checkScryfall: options.scryfallCheck
    });
    printPlan(plan);
    if (plan.errors.length > 0) {
      process.exitCode = 1;
      return;
    }
    if (!options.yes) {
      console.log("Dry run only: re-run with --yes to apply.");
      return;
    }

    const iconNames = new Set(local.file ? iconImageNames(local.file) : []);
    const images: Record<string, string> = {};
    const icons: Record<string, string> = {};
    for (const name of present) {
      const full = path.join(baseDir, name);
      if (iconNames.has(name)) {
        icons[name] = fs.readFileSync(full, "utf8");
        continue;
      }
      const { uploadId } = await storeCustomImage(fs.readFileSync(full), {
        originalName: name,
        uploadedBy: ownerId
      });
      images[name] = uploadId;
      process.stdout.write(`Stored ${Object.keys(images).length} image(s)\r`);
    }
    console.log();

    const result = await applyImport(raw, {
      ownerId,
      images,
      icons,
      checkScryfall: options.scryfallCheck
    });
    if (!result.applied) {
      printPlan(result.plan);
      process.exitCode = 1;
      return;
    }
    console.log(
      `Imported ${result.plan.added.length} new and ${result.plan.updated.length} updated card(s); removed ${result.plan.removed.length}.`
    );
  } finally {
    await mongoose.disconnect();
  }
}

run().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
