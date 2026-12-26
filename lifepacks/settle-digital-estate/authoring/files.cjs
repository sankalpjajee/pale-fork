'use strict';
// Ruth's Files: two folders and five short text files. None of them carries a graded fact.
const crypto = require('node:crypto');
const { at, seeded } = require('./lib.cjs');
const { OWNER, P } = require('./people.cjs');

const ACCOUNT = 'files-ruth';
const DATASET = 'settle-digital-estate-files';

const FOLDERS = [
  ['folder-work', 'Work', at('2025-01-08', '19:00')],
  ['folder-home', 'Home', at('2025-01-22', '20:10')],
];

// id, asset, folder, name, when, where it came from, text
const FILES = [
  ['file-resume', 'resume', 'folder-work', 'Resume, court interpreting', at('2025-01-08', '19:05'), 'My own',
    `Ruth Adeyemi\nCourt interpreter, Yoruba and French, in Seattle since 1995\n\nCertified for the courts since 2003.\nTrials, hearings and depositions, interpreting in the room and over the telephone.\nTraining days given: legal French for beginners, 2019 and 2022.\nBA in French, Ibadan, 1994.\n\n${P.ruth.phone}\n${P.ruth.mail}\n`],
  ['file-rates-2026', 'rates-2026', 'folder-work', 'Rates 2026', at('2026-01-05', '12:10'), 'My own',
    'Rates from January 1, 2026\n\nA full day, nine to four: $480.00.\nHalf a day, up to three hours: $260.00.\nOutside Seattle: the train fare as well.\nCancelled later than the day before: half the rate.\nThe courts pay their own rate, $180.00 for half a day.\n\nThe same as in 2025.\n'],
  ['file-crane-glossary', 'crane-glossary', 'folder-work', 'Glossary, crane case', at('2025-06-12', '17:40'), 'My own forty pages, cut down to what was used',
    'English, French\n\ncounterweight: contrepoids\nhook: crochet\nload chart: abaque de charge\noutrigger: stabilisateur\nspreader bar: palonnier\nwinch: treuil\nground crew: personnel au sol\nnear miss: quasi-accident in a report; a witness says "un accident qui a failli arriver"\n'],
  ['file-unit-214', 'unit-214', 'folder-home', 'Unit 214, what is in it', at('2025-01-22', '20:15'), 'Written down after I put the last boxes in',
    "Rainier Storage, unit 214\n\nFour boxes from the garage: books, and tax papers from 2012 to 2019.\nThe sewing machine that was Mummy's.\nTunde's drums. He says he will come for them.\nSade's skis.\nGarden netting, two rolls.\nThe tall lamp.\n\nThe key is on the hook behind the door, the code is in my head.\n"],
  ['file-grace-2025', 'grace-2025', 'folder-home', "Daddy's grace, Thanksgiving 2025", at('2025-11-28', '10:30'), 'Copied from the card he read from',
    'For this table and for those who set it (1) we give thanks.\nFor the ones who came by train (2) and the ones who came on foot (3) we give thanks.\nMay the food be hot and the speeches short. Amen.\n\n(1) Folake.\n(2) Ruth and Tunde. The pie also.\n(3) The neighbours from number nine, who are always welcome.\n'],
];

function buildFiles() {
  const records = FOLDERS.map(([id, name, when]) => ({ id, account_id: ACCOUNT, ...seeded(when), name, parent_id: null, kind: 'folder', trashed: false, versions: [] }));
  const assets = [];
  const descriptors = [];
  for (const [id, asset, folder, name, when, source, text] of FILES) {
    records.push({ id, account_id: ACCOUNT, ...seeded(when), name, parent_id: folder, kind: 'file', trashed: false, versions: [{ number: 1, asset_id: asset, at: when, source }] });
    const bytes = Buffer.from(text, 'utf8');
    assets.push({ asset_id: asset, path: `assets/${asset}.txt`, bytes });
    descriptors.push({
      schema_version: 'pale.asset-descriptor.v1', asset_id: asset, scope: { level: 'package', app_id: 'files' }, roles: ['content.attachment'],
      subjects: [{ app_id: 'files', account_id: ACCOUNT, object_type: 'file', object_id: id }], mime_type: 'text/plain', availability: { status: 'ready' },
      storage: { adapter: 'storage.file', path: `assets/${asset}.txt`, packaging: 'bundled' },
      integrity: { bytes: bytes.length, sha256: crypto.createHash('sha256').update(bytes).digest('hex') },
      provenance: { dataset_id: DATASET, source_ids: ['authored'] }, publication: 'public', access: { audience: ['agent'], rule: 'parent_object' }, media: {}, extensions: [],
    });
  }
  const catalog = { schema_version: 'pale.asset-catalog.v1', catalog_id: DATASET, app_id: 'files', dataset_ref: 'dataset.json', assets: descriptors, extensions: [] };
  const dataset = {
    schema_version: 'pale.dataset.v1', dataset_id: DATASET, version: '0.1.0',
    description: "Invented documents in Ruth's Files for the settle-digital-estate task.",
    record_source_ids: ['authored'],
    sources: [{ source_id: 'authored', kind: 'synthetic', description: 'Written by hand for this task; nothing collected.', uri: null, license: 'MIT', usage: 'permitted', collection: null,
      generation: { method: 'manual', tool: 'build-workspace.cjs', tool_version: '0.1.0', seed: null, parameters: {} } }],
    transformations: ['None. Records and file contents are written by hand.'],
    expected_counts: { records: records.length, assets: assets.length },
    quality_policy: { duplicate_records: 'reject', duplicate_assets: 'reject', missing_assets: 'allow_declared' },
    review: { status: 'pending', reviewer: null, notes: 'Automated checks do not replace human review.' },
  };
  return { seed: { account_id: ACCOUNT, owner_person_id: OWNER, files: records }, assets, catalog, dataset, texts: Object.fromEntries(FILES.map((f) => [f[0], f[6]])) };
}

module.exports = { ACCOUNT, buildFiles };
