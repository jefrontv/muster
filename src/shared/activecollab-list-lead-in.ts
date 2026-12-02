// ActiveCollab lists and paragraphs have no margins, so a blank paragraph before a list leaves an empty line under its lead-in.
const BLANK_BEFORE_LIST =
  /(?:<p(?:\s[^>]*)?>(?:\s|&nbsp;|&#160;|\xa0|<br\s*\/?>)*<\/p>\s*)+(?=<(?:ul|ol)[\s>])/gi

export function dropBlankLineBeforeLists(html: string): string {
  return html.replace(BLANK_BEFORE_LIST, '')
}
