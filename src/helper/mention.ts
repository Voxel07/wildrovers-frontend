// Finding the "@name" being typed in the forum editor (MentionSuggestions).

/** Characters of a name; a name may consist of up to four words. */
const WORD = '[\\p{L}\\p{N}_.()-]';
/**
 * "@" directly after a space, bracket or line start, followed by up to 40 name characters, also
 * over a space once the next word has begun ("@Max M").
 */
const MENTION_BEFORE_CURSOR = new RegExp(`(?:^|[\\s(])@((?:${WORD}{1,40}(?:[ \\u00a0]${WORD}{1,40}){0,3})?)$`, 'u');

/** The text typed after the "@" before the cursor (possibly empty), or null when no name is typed there. */
export function mentionQuery(textBeforeCursor: string): string | null {
  const match = MENTION_BEFORE_CURSOR.exec(textBeforeCursor);
  return match && match[1].length <= 50 ? match[1] : null;
}

/** Whether the name still fits what is typed: suggestions arrive after more has been typed. */
export function fitsMention(userName: string, query: string): boolean {
  return userName.toLowerCase().startsWith(query.replace(/\u00a0/g, ' ').toLowerCase());
}
