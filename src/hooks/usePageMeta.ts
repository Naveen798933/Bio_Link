import { useEffect } from 'react';

export function usePageMeta(title: string, description?: string) {
  useEffect(() => {
    const previousTitle = document.title;
    document.title = title;
    const previous = new Map<HTMLMetaElement, string>();
    const values = [
      ['name', 'description', description || title],
      ['property', 'og:title', title],
      ['property', 'og:description', description || title],
      ['name', 'twitter:title', title],
      ['name', 'twitter:description', description || title],
    ];
    for (const [attr, key, value] of values) {
      const tag = document.querySelector<HTMLMetaElement>(`meta[${attr}="${key}"]`);
      if (tag) {
        previous.set(tag, tag.content);
        tag.content = value;
      }
    }
    return () => {
      document.title = previousTitle;
      previous.forEach((value, tag) => { tag.content = value; });
    };
  }, [title, description]);
}
