import { passageDigest, readVenusPassage, venusDraft } from '../utils/venusPassage';
import { useState } from 'react';
import { ideas } from './EarthboundIdeas';
import './veritas.css';

// These are editable questions. Selecting a node never calls an MCP tool.
export const questions = [
  ['Start here', 'शुरुआत', 'I have a document I want to keep under my control. How can I ask one question about it while sharing only a permitted excerpt?', 'मैं अपना दस्तावेज़ अपने नियंत्रण में रखना चाहता हूँ। केवल अनुमत अंश साझा करके मैं उस पर एक सवाल कैसे पूछूँ?'],
  ['Two sources', 'दो स्रोत', 'Compare two permitted excerpts. Where do they agree, where do they differ, and what is missing? Cite each separately.', 'दो अनुमत अंशों की तुलना करें। कहाँ सहमति है, कहाँ अंतर है और क्या जानकारी अधूरी है? दोनों के स्रोत अलग दें।'],
  ['Discovery', 'खोज', 'Which permitted passage supports my claim? Show its source and location. If no passage is available, say so.', 'मेरे दावे के समर्थन में कौन सा अनुमत अंश है? उसका स्रोत और स्थान दिखाएँ। अंश उपलब्ध न हो तो साफ़ बताएँ।'],
  ['Access', 'पहुँच', 'How could two organizations allow a read-only search without sharing passwords? Explain what the receiving service can see.', 'दो संस्थाएँ पासवर्ड साझा किए बिना केवल पढ़ने के लिए खोज की अनुमति कैसे दे सकती हैं? दूसरी सेवा क्या देख सकेगी?'],
  ['Local research', 'स्थानीय शोध', 'How could I search my Markdown files offline and keep each answer linked to the original passage? Explain which steps stay local.', 'मैं अपनी मार्कडाउन फ़ाइलों को ऑफ़लाइन कैसे खोजूँ और हर उत्तर को मूल अंश से कैसे जोड़ूँ? कौन से चरण स्थानीय रहेंगे?'],
  ['Venus', 'शुक्र', 'Which dated line in the river keeper’s notebook supports the claim? Quote only the shared passage and give its locator. Flag missing evidence.', 'नदी के रखवाले की डायरी में किस तारीख़ की पंक्ति दावे का समर्थन करती है? केवल साझा अंश उद्धृत करें और उसका स्थान दें। साक्ष्य की कमी बताएँ।'],
  ['Moon', 'चंद्रमा', 'Translate the warning into English and Hindi. Explain how संभावना differs from certainty. Preserve the uncertainty in both versions.', 'चेतावनी अंग्रेज़ी और हिंदी में लिखें। संभावना और निश्चितता में अंतर समझाएँ। दोनों भाषाओं में अनिश्चितता बनाए रखें।'],
  ['Mars', 'मंगल', 'Separate the gauge measurement from the flood forecast. Give the time, units and source of each where available. Mark missing details.', 'जलस्तर के माप और बाढ़ के पूर्वानुमान को अलग रखें। जहाँ उपलब्ध हो, दोनों का समय, इकाई और स्रोत दें। अधूरी जानकारी चिह्नित करें।'],
  ['Red Hollow', 'रेड हॉलो', 'Draft a note in English and Hindi for both riverbanks. Separate known facts, unresolved claims and questions for a human reviewer. Leave the decision open.', 'नदी के दोनों किनारों के लिए अंग्रेज़ी और हिंदी में एक नोट लिखें। ज्ञात तथ्य, अनसुलझे दावे और मानव समीक्षक के प्रश्न अलग रखें। निर्णय खुला छोड़ें।'],
] as const;

export const pageQuestions = {
  documents: ['Documents', 'दस्तावेज़', 'From the selected excerpt, identify one claim and its source. What should I remove before sharing?', 'चुने हुए अंश में एक दावा और उसका स्रोत बताएँ। साझा करने से पहले मुझे क्या हटाना चाहिए?'],
  gates: ['Gates', 'जाँच', 'Which checks have recorded results? Separate passed, failed, unrun and human review items. Cite the supplied report.', 'किन जाँचों के परिणाम दर्ज हैं? सफल, असफल, लंबित और मानव समीक्षा वाले मामले अलग करें। दी गई रिपोर्ट का संदर्भ दें।'],
  market: ['Market', 'बाज़ार', 'Separate dated market observations from sentiment and forecasts. Cite the supplied sources and flag missing dates.', 'तारीख़ सहित बाज़ार के आँकड़ों को धारणा और पूर्वानुमान से अलग करें। दिए गए स्रोतों का उल्लेख करें और ग़ायब तारीख़ें बताएँ।'],
  github: ['GitHub', 'गिटहब', 'What changed in the supplied commit? Cite changed paths and test results separately. Which runtime checks are still unverified?', 'दिए गए कमिट में क्या बदला? बदली हुई फ़ाइलों और परीक्षण परिणामों को अलग दिखाएँ। कौन सी रनटाइम जाँचें अभी अपुष्ट हैं?'],
} as const;

export type Landing = keyof typeof pageQuestions;
export function VeritasPromptEngine({ current, landing, choose }: {
  current?: string;
  landing?: Landing;
  choose: (draft: string) => void;
}) {
  const [index, select] = useState(() => landing ? -1 : Math.max(0, ideas.findIndex(i => i.id === current)));
  const [title, hindi, en, hi] = index === -1 && landing ? pageQuestions[landing] : questions[index];
  return <section className="veritas-stars" aria-label="Veritas · Earthbound">
    <div className="vs-map">
      <svg viewBox="0 0 450 56" preserveAspectRatio="none" aria-hidden="true">
        <path d="M0 52 Q225 -39 450 52" stroke="#628ab1" fill="none"/>
      </svg>
      {ideas.map(({ id }, i) => <button type="button" key={id} id={'veritas-' + id}
        aria-label={id + ' · ' + questions[i][0]} aria-pressed={index === i}
        onClick={() => select(i)}>
        <svg viewBox="0 0 32 32" aria-hidden="true">
          <circle cx="16" cy="16" r="12" fill="#102a45" stroke="currentColor"/>
          <path d="M16 5 L18 14 27 16 18 18 16 27 14 18 5 16 14 14Z" fill="currentColor"/>
        </svg>{id}
      </button>)}
    </div>
    {landing && <button type="button" onClick={() => select(-1)} aria-pressed={index === -1}>
      {pageQuestions[landing][0]} · <span lang="hi">{pageQuestions[landing][1]}</span>
    </button>}
    <div aria-live="polite">
      <strong>{title} · <span lang="hi">{hindi}</span></strong>
      <p>{en}</p><p lang="hi">{hi}</p>
    </div>
    <button type="button" lang="en" onClick={() => choose(en)}>Edit in English</button>
    <button type="button" lang="hi" onClick={() => choose(hi)}>हिंदी में लिखें</button>
    {ideas[index]?.id === 'VI' && <VenusEvidence choose={choose} />}
  </section>;
}

function VenusEvidence({ choose }: { choose: (draft: string) => void }) {
  const [state, setState] = useState<'idle' | 'loading' | 'failed' | Awaited<ReturnType<typeof readVenusPassage>>>('idle');
  async function open() {
    setState('loading');
    try { setState(await readVenusPassage()); }
    catch { setState('failed'); }
  }
  return <aside className="vs-source" aria-label="Library evidence">
    <strong>Library example · <span lang="hi">पुस्तकालय का उदाहरण</span></strong>
    <p>Try a real example separate from the river story. How can I find the original post?</p>
    <p lang="hi">एक असली उदाहरण देखें। मैं मूल पोस्ट कैसे खोजूँ?</p>
    {typeof state === 'string' ? <>
      {state === 'failed' && <p role="alert">UNRESOLVED · Cannot check the excerpt. No passage added.</p>}
      <button type="button" disabled={state === 'loading'} onClick={open}>
        Read source · <span lang="hi">स्रोत पढ़ें</span>
      </button>
    </> : <>
      <p role="status">SOURCE_REPORTED · Local copy matches its SHA-256 digest.</p>
      <blockquote>{state.content}</blockquote>
      <a href={state.source_locator} target="_blank" rel="noopener noreferrer">Library AGENTS.md · lines 383–394 ↗</a>
      <details>
        <summary>Source details · स्रोत विवरण</summary>
        <p>{state.source_id} · {state.retrieval_timestamp}</p>
        <p>Commit {state.commit_sha}</p>
        <p>Excerpt SHA-256 {passageDigest}</p>
      </details>
      <p>Include this excerpt and citation in an editable question. Send shares them with your selected provider.</p>
      <p lang="hi">भेजने पर यह अंश और स्रोत चुनी हुई सेवा को मिलेंगे।</p>
      <button type="button" onClick={() => choose(venusDraft('en', state))}>Ask with source</button>
      <button type="button" lang="hi" onClick={() => choose(venusDraft('hi', state))}>स्रोत के साथ पूछें</button>
    </>}
  </aside>;
}
