// Deletes every takeaway order in Sanity (published and draft), e.g. to clear out test orders.
// Leaves everything else alone, including the "spreadsheet emailed" note (orders.sheet-email-log).
// Run it from GitHub: Actions → "Delete all takeaway orders" → Run workflow.
//   SANITY_WRITE_TOKEN=<editor token> node studio/scripts/clear-orders.mjs [--dry-run]
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { createClient } from '@sanity/client';

const root = new URL('../../', import.meta.url).pathname;
const project = JSON.parse(await readFile(join(root, 'sanity.project.json'), 'utf8'));
const token = process.env.SANITY_WRITE_TOKEN;
if (!token) {
  console.error('Set SANITY_WRITE_TOKEN to an Editor token from sanity.io/manage (API → Tokens).');
  process.exit(1);
}
const dryRun = process.argv.includes('--dry-run');

const client = createClient({
  projectId: process.env.SANITY_STUDIO_PROJECT_ID || project.projectId,
  dataset: process.env.SANITY_STUDIO_DATASET || project.dataset,
  apiVersion: '2026-11-01',
  token,
  useCdn: false,
  perspective: 'raw', // include drafts and private "orders.…" documents
});

const orders = await client.fetch('*[_type == "order"]{ _id, reference, takeawayDate }');
console.log(`Found ${orders.length} order document(s).`);
for (const o of orders) console.log(`  ${o.reference ?? o._id}  ${o.takeawayDate ?? ''}`);
if (dryRun || !orders.length) {
  if (dryRun) console.log('Dry run: nothing deleted. Type DELETE when running the workflow to delete them.');
  process.exit(0);
}
for (let i = 0; i < orders.length; i += 100) {
  const tx = client.transaction();
  for (const o of orders.slice(i, i + 100)) tx.delete(o._id);
  await tx.commit({ visibility: 'async' });
}
console.log(`Deleted ${orders.length} order document(s).`);
