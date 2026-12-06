const px = value => Number.isFinite(value) ? Math.min(250, Math.max(0, Math.ceil(value))) : 0;

export function zeroViewport(telegram) {
  if (!telegram?.initData) return {embedded:false,top:0,bottom:0};
  const screen = telegram.safeAreaInset || {};
  const content = telegram.contentSafeAreaInset || {};
  if (!telegram.isFullscreen) return {embedded:true,top:0,bottom:px(content.bottom)};
  const mobile = ['ios','android','android_x'].includes(telegram.platform);
  return {
    embedded:true,
    // Telegram's device inset and its overlaid controls are additive.
    // Older mobile WebViews may send neither until the first inset event.
    top:Math.max(px(screen.top)+px(content.top),mobile && !px(content.top) ? 92 : 0),
    bottom:Math.max(px(screen.bottom)+px(content.bottom),telegram.platform==='ios'?20:0),
  };
}
