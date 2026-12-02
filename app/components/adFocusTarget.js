// Recognize vendor-owned UI, not arbitrary embeds or every element named "ad".
const AD_CONTAINER = '.adthrive-ad,.adthrive-video-player,.raptive-player,[id^="adthrive-"],[id^="cls-video-container-"],[aria-label="Raptive Video Player"]';
export function isAdFocusTarget(element) {
  if (!element?.closest) return false;
  if (element.closest(AD_CONTAINER)) return true;
  return element.tagName === 'IFRAME' && /^(google_ads_iframe_|aswift_|ad_iframe|goog_)/.test(element.id || element.name || '');
}
