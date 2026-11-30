import { LessonPost, SiteConfig } from '../types';

function setMetaTag(selector: string, attrName: 'name' | 'property', key: string, content: string) {
  let el = document.querySelector(selector) as HTMLMetaElement | null;
  if (!el) {
    el = document.createElement('meta');
    el.setAttribute(attrName, key);
    document.head.appendChild(el);
  }
  el.setAttribute('content', content);
}

export function syncDocumentSEO(siteConfig: SiteConfig, activeLesson?: LessonPost | null) {
  const title = activeLesson
    ? activeLesson.seo.metaTitle || `${activeLesson.title} | ${siteConfig.brandName}`
    : siteConfig.globalSeo.defaultMetaTitle || siteConfig.brandName;

  const description = activeLesson
    ? activeLesson.seo.metaDescription ||
      `${activeLesson.thaiSentence} (${activeLesson.koreanTranslation})`
    : siteConfig.globalSeo.defaultMetaDescription;

  const keywords = activeLesson
    ? activeLesson.seo.keywords || activeLesson.tags.join(', ')
    : siteConfig.globalSeo.defaultKeywords;

  const ogImage = activeLesson
    ? activeLesson.seo.ogImage || activeLesson.thumbnailUrl || siteConfig.globalSeo.defaultOgImage
    : siteConfig.globalSeo.defaultOgImage;

  document.title = title;
  setMetaTag('meta[name="description"]', 'name', 'description', description);
  setMetaTag('meta[name="keywords"]', 'name', 'keywords', keywords);
  setMetaTag('meta[property="og:title"]', 'property', 'og:title', title);
  setMetaTag('meta[property="og:description"]', 'property', 'og:description', description);
  setMetaTag('meta[property="og:site_name"]', 'property', 'og:site_name', siteConfig.brandName);
  setMetaTag('meta[name="twitter:title"]', 'name', 'twitter:title', title);
  setMetaTag('meta[name="twitter:description"]', 'name', 'twitter:description', description);

  if (ogImage && !ogImage.startsWith('svg://')) {
    setMetaTag('meta[property="og:image"]', 'property', 'og:image', ogImage);
    setMetaTag('meta[name="twitter:image"]', 'name', 'twitter:image', ogImage);
  }

  // Update JSON-LD
  const jsonLdScript = document.getElementById('app-jsonld');
  if (jsonLdScript) {
    const payload = activeLesson
      ? {
          '@context': 'https://schema.org',
          '@type': 'LearningResource',
          name: title,
          description,
          inLanguage: ['ko', 'th'],
          learningResourceType: activeLesson.category === 'drama' ? 'Drama Dialogue' : 'Song Lyrics Alphabet',
          text: activeLesson.thaiSentence,
        }
      : {
          '@context': 'https://schema.org',
          '@type': 'WebApplication',
          name: siteConfig.brandName,
          applicationCategory: 'EducationalApplication',
          inLanguage: 'ko',
          operatingSystem: 'All',
          description,
        };
    jsonLdScript.textContent = JSON.stringify(payload);
  }
}
