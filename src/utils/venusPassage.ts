import type { Step5JessrsdSvgInput } from './step5McpBundleGenerator.ts';
import { scanRawTextPC001 } from './promptRetrieval.ts';
import { sha256Hex } from './validators.ts';

// Exact UTF-8 lines 383–394, LF separators, no trailing newline. Independent of the river illustration.
const revision = 'e274753ccc97520ed345a4b03789d8a667dc14d4';
export const passageDigest = 'dde6c3609441cc5a352f294ad988710d630e1d5c201daeda0ae6543623f178de';
export const venusQuery = { scope: 'jessrsd_svg', query: 'vi-passage-01', max_results: 1 } as const;
const passage: Readonly<Step5JessrsdSvgInput> = Object.freeze({
  source_id: 'library:AGENTS.md:vi-passage-01',
  source_locator: 'https://github.com/jessrsd2025-svg/museintelligence-library/blob/' + revision + '/AGENTS.md#L383-L394',
  path: 'AGENTS.md',
  commit_sha: revision,
  retrieval_timestamp: '2026-12-30T20:10:53Z',
  operation: 'READ',
  content: "The library's governed corpus is the full public scrape of\n\"jessrsd's Blog\" (580 published posts, 2023-12-22 to 2026-11-27),\none file per post under `library/`, indexed in `index.json`\n(title, date, url, source_id, source_locator, path,\nretrieval_timestamp). Every\npost is a governed source object: `source_id` is\n`SRC-WP-<WordPress post ID>`, `source_locator` is the post URL, and\n`retrieval_timestamp` is 2026-11-27T16:42:05Z (the scrape). All\nclaims drawn from these posts are SOURCE_REPORTED unless\nhuman-reviewed. The index must match the scrape exactly — same\ncount, same titles, same dates, same URLs — verified by\n`tests/test_readingroom.py::test_index_matches_scrape`.",
});

// Only this pinned excerpt is eligible for this star. A digest checks bytes, not truth.
export async function readVenusPassage(): Promise<Readonly<Step5JessrsdSvgInput>> {
  const digest = await sha256Hex(new TextEncoder().encode(passage.content));
  if (digest !== passageDigest || !scanRawTextPC001(passage.content).ok) {
    throw new Error('Unresolved library passage');
  }
  return passage;
}

export function venusDraft(lang: 'en' | 'hi', source: Readonly<Step5JessrsdSvgInput>) {
  const question = lang === 'en'
    ? 'How can I find the original post? What can I trust before a person reviews it? Use only the passage below and cite the source.'
    : 'मैं मूल पोस्ट कैसे खोजूँ? किसी व्यक्ति की समीक्षा से पहले मैं किस बात पर भरोसा कर सकता हूँ? केवल नीचे दिए गए अंश का उपयोग करें और स्रोत बताएँ।';
  return [question, 'SOURCE_REPORTED · ' + source.source_id, source.source_locator, source.content].join('\n\n');
}
