export function wikiSlugPart(value) {
  return value
    .replaceAll('\\', '/')
    .split('/')
    .filter(Boolean)
    .map((part) => {
      const normalized = part
        .normalize('NFKD')
        .replace(/[\u0300-\u036f]/g, '')
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-|-$/g, '');
      return (
        normalized ||
        [...part].map((character) => `u${character.codePointAt(0).toString(16)}`).join('-')
      );
    })
    .join('-');
}
