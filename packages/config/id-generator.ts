/**
 * Transliteration map for Cyrillic to Latin characters
 */
const CYRILLIC_TO_LATIN: Record<string, string> = {
  // Russian
  'а': 'a', 'б': 'b', 'в': 'v', 'г': 'g', 'д': 'd', 'е': 'e', 'ё': 'yo',
  'ж': 'zh', 'з': 'z', 'и': 'i', 'й': 'y', 'к': 'k', 'л': 'l', 'м': 'm',
  'н': 'n', 'о': 'o', 'п': 'p', 'р': 'r', 'с': 's', 'т': 't', 'у': 'u',
  'ф': 'f', 'х': 'h', 'ц': 'ts', 'ч': 'ch', 'ш': 'sh', 'щ': 'sch',
  'ъ': '', 'ы': 'y', 'ь': '', 'э': 'e', 'ю': 'yu', 'я': 'ya',
  'А': 'A', 'Б': 'B', 'В': 'V', 'Г': 'G', 'Д': 'D', 'Е': 'E', 'Ё': 'Yo',
  'Ж': 'Zh', 'З': 'Z', 'И': 'I', 'Й': 'Y', 'К': 'K', 'Л': 'L', 'М': 'M',
  'Н': 'N', 'О': 'O', 'П': 'P', 'Р': 'R', 'С': 'S', 'Т': 'T', 'У': 'U',
  'Ф': 'F', 'Х': 'H', 'Ц': 'Ts', 'Ч': 'Ch', 'Ш': 'Sh', 'Щ': 'Sch',
  'Ъ': '', 'Ы': 'Y', 'Ь': '', 'Э': 'E', 'Ю': 'Yu', 'Я': 'Ya',
  // Ukrainian
  'є': 'ye', 'і': 'i', 'ї': 'yi', 'ґ': 'g',
  'Є': 'Ye', 'І': 'I', 'Ї': 'Yi', 'Ґ': 'G',
};

/**
 * Transliterate Cyrillic characters to Latin
 */
function transliterate(text: string): string {
  return text
    .split('')
    .map(char => CYRILLIC_TO_LATIN[char] || char)
    .join('');
}

/**
 * Slugify text: transliterate, lowercase, replace non-alphanumeric with dashes
 */
export function slugify(text: string): string {
  return transliterate(text)
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-') // Replace non-alphanumeric with dashes
    .replace(/^-+|-+$/g, '')      // Remove leading/trailing dashes
    .replace(/-{2,}/g, '-');       // Collapse multiple dashes
}

/**
 * Generate unique ID from name, checking for collisions
 */
export function generateUniqueId(name: string, existingIds: string[]): string {
  const baseId = slugify(name) || 'untitled-flow';

  // No collision, return as is
  if (!existingIds.includes(baseId)) {
    return baseId;
  }

  // Find the next available number suffix
  let counter = 2;
  while (existingIds.includes(`${baseId}-${counter}`)) {
    counter++;
  }

  return `${baseId}-${counter}`;
}
