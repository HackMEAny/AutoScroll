/**
 * Facebook Reels Adapter for ReelFlow
 */

class FacebookReelsAdapter {
  constructor(controller) {
    this.controller = controller;
    this.platformId = 'facebook';
    this.lastScrollTime = 0;
  }

  isMatchingUrl() {
    return window.location.hostname.includes('facebook.com') && 
           (window.location.pathname.includes('/reel') || window.location.pathname.includes('/watch'));
  }

  getCurrentReelContainer() {
    const video = this.getVideoElement();
    if (!video) return null;
    return video.closest('[role="dialog"]') || 
           video.closest('[role="main"]') || 
           video.closest('div[data-pagelet]') || 
           video.parentElement;
  }

  getVideoElement() {
    const allVideos = Array.from(document.querySelectorAll('video'));
    // Prioritize playing video in viewport
    const playing = allVideos.find(v => ReelUtils.isInViewport(v) && !v.paused);
    if (playing) return playing;

    // Fallback: visible video closest to center
    const windowCenter = window.innerHeight / 2;
    let closestVideo = null;
    let minDistance = Infinity;

    for (const v of allVideos) {
      if (ReelUtils.isInViewport(v)) {
        const rect = v.getBoundingClientRect();
        const dist = Math.abs((rect.top + rect.height / 2) - windowCenter);
        if (dist < minDistance) {
          minDistance = dist;
          closestVideo = v;
        }
      }
    }

    return closestVideo;
  }

  getVideoIdentifier(video) {
    const match = window.location.pathname.match(/\/reel\/([0-9a-zA-Z_-]+)/);
    if (match && match[1]) {
      return match[1];
    }
    if (!video) return 'fb_' + Date.now();
    // Cache fallback id on the element; changing it every tick cancels scrollTimer.
    if (video._rf_id) return video._rf_id;
    const src = (video.currentSrc || video.src || '').split('?')[0];
    video._rf_id = src || 'fb_' + Math.random().toString(36).substring(2, 9);
    return video._rf_id;
  }

  isCurrentReelAd() {
    const container = this.getCurrentReelContainer();
    if (!container) return false;

    // Check for Sponsored elements
    const spans = container.querySelectorAll('span, a, div');
    for (const el of spans) {
      const text = el.textContent?.trim().toLowerCase();
      if (text === 'sponsored' || text === 'paid partnership') {
        return true;
      }
    }

    // Check aria-labels
    if (container.querySelector('[aria-label*="Sponsored" i], [aria-label*="Advertiser" i]')) {
      return true;
    }

    return false;
  }

  scrollToNext() {
    const now = Date.now();
    if (now - this.lastScrollTime < 700) return;
    this.lastScrollTime = now;

    // 1. Click FB's next reel/card button (don't use ReelUtils.isInViewport: FB buttons are <50px,
    // and avoid loose "down"/"next" matches that hit Download/menu controls).
    const nextLabel = /^(next\s+(reel|video|card|item)|go\s+to\s+next(\s+(reel|video|card|item))?|scroll\s+down)$/i;
    const buttons = document.querySelectorAll('button, div[role="button"], span[role="button"]');
    for (const btn of buttons) {
      if (btn.closest('[role="menu"], header')) continue;
      const aria = (btn.getAttribute('aria-label') || '').trim();
      if (!nextLabel.test(aria)) continue;
      const rect = btn.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0 || rect.bottom < 0 || rect.top > window.innerHeight) continue;
      const style = window.getComputedStyle(btn);
      if (style.display === 'none' || style.visibility === 'hidden' || style.opacity === '0') continue;
      btn.click();
      return;
    }

    // 2. Focus reel and send ArrowDown shortcut
    const video = this.getVideoElement();
    const container = this.getCurrentReelContainer();
    try {
      (video || container || document.body).focus({ preventScroll: true });
    } catch (e) {}
    ReelUtils.triggerNextKey();

    // 3. Wheel event for virtualized/scroll-snap Reels feeds
    const wheelTarget = video || container || document.body;
    wheelTarget.dispatchEvent(new WheelEvent('wheel', {
      deltaY: window.innerHeight || 800,
      deltaMode: 0,
      bubbles: true,
      cancelable: true,
      composed: true,
      view: window
    }));

    // 4. Scroll nearest scrollable ancestor (FB Reels often lives in a dialog/container)
    let scroller = video?.parentElement || container;
    while (scroller && scroller !== document.body && scroller !== document.documentElement) {
      if (scroller.scrollHeight > scroller.clientHeight + 20) {
        const overflowY = window.getComputedStyle(scroller).overflowY;
        if (overflowY === 'auto' || overflowY === 'scroll') {
          scroller.scrollBy({ top: window.innerHeight * 0.9, behavior: 'smooth' });
          return;
        }
      }
      scroller = scroller.parentElement;
    }

    window.scrollBy({
      top: window.innerHeight * 0.9,
      behavior: 'smooth'
    });
  }
}

window.FacebookReelsAdapter = FacebookReelsAdapter;
