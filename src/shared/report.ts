/** A meaning the viewer marked as wrong. It stays on this computer until they send it. */
export interface Report {
  word: string;
  pos: string;
  /** The meaning the card showed. */
  def: string;
  line: string;
  at: number;
  /** The page to send it was opened. MeanIt cannot see whether it was posted. */
  opened?: boolean;
}

const PAGE = 'https://github.com/OREWA-PRANESH/MeanIt/issues/new';
/** Without a sign-in, GitHub carries the address inside that of its sign-in page. Above about 6,300 letters it loses the report. */
const LONGEST = 6000;
const LINE = 200, MOST = 3500; // letters of a line, and of one line once it is part of an address

export const reportKey = (word: string, def: string) => `r:${word}|${def}`;

/** One line, without the marks that would end the block it stands in. Other alphabets take far more room in an address. */
const flat = (text: string) => {
  const letters = [...text.replace(/`/g, "'").replace(/\s+/g, ' ').trim()].slice(0, LINE);
  while (new URLSearchParams([['', letters.join('')]]).toString().length * 5 / 3 > MOST) letters.pop();
  return letters.join('');
};

/** The page on which the viewer can check and post the reports. count: how many of them fit. */
export function reportPage(reports: Report[], version: string): { url: string; count: number } {
  const page = (some: Report[]) => {
    const names = some.map((r) => r.word), more = names.length - 3;
    const title = `Wrong meaning${names.length > 1 ? 's' : ''}: ${names.slice(0, 3).join(', ')}${more > 0 ? ` and ${more} more` : ''}`;
    const blocks = some.map((r) => `Word:      ${flat(r.word)} (${flat(r.pos)})\nShown:     ${flat(r.def)}\nLine:      ${flat(r.line)}\nShould be: `);
    return `${PAGE}?${new URLSearchParams({ title, body: `If you know the right meaning, write it after "Should be". You can also leave it empty.\n\n\`\`\`\n${blocks.join('\n\n')}\n\`\`\`\n\nMeanIt ${version}` })}`;
  };
  let count = 1;
  while (count < reports.length && encodeURIComponent(page(reports.slice(0, count + 1))).length <= LONGEST) count++;
  return { url: page(reports.slice(0, count)), count };
}
