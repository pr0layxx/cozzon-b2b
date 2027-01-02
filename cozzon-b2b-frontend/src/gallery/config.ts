const desktop = { duration: 3000, delay: 500, idle: 10000, intensity: .25 }

export const galleryConfig = {
  grid: {
    desktop: { columns: 4, gap: 5, ratio: '4 / 5', limit: 8 },
    tablet: { columns: 3, gap: 5, ratio: '4 / 5', limit: 6 },
    mobile: { columns: 2, gap: 4, ratio: '1 / 1', limit: 8 },
  },
  viewer: { swipeEnabled: true, keyboardNavigation: true, videoInitiallyMuted: true, swipeThreshold: 50 },
  pageSize: 24,
  hover: { enabled: true, scale: 1.03, duration: 300 },
  shine: {
    enabled: true,
    homepageOnly: true,
    gradientAngle: 135,
    widthPercent: 12,
    visibilityThreshold: .25,
    desktop,
    mobile: { duration: 2500, delay: 400, idle: 12000, intensity: .18 },
  },
}
