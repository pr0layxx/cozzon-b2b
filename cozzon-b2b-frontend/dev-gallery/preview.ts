// Development-only layout samples extracted from the supplied design reference.
// The three silent motion fixtures exercise playback. They are not production footage.
import type { GalleryItem } from '../src/gallery/service'
const descriptions = [
  'Heat press transferring a pattern onto a black shirt',
  'Group in matching green shirts',
  'Stitching a seam in cream fabric',
  'Stacks of folded cotton shirts',
  'Inspecting a screen-printed T-shirt',
  'Peeling a transfer from a tiger print',
  'Two people holding matching printed T-shirts',
  'Folding and packing garments for dispatch',
]
const tiles: GalleryItem[] = descriptions.map((altText, index) => {
  const source = '/dev-gallery/' + (index+1)
  const video = [1,3,6].includes(index+1)
  return {
    posterIncludesPlay: video, id: String(index+1), type: video ? 'video' : 'image',
    mediaUrl: source + (video ? '.mp4' : '.webp'), thumbnailUrl: source + '.webp',
    altText: 'Layout preview: ' + altText, focalPointX: 50, focalPointY: [2,5,7,8].includes(index+1) ? 10 : 50,
  }
})
export function preview(page: number, limit: number) {
  return { items: tiles.slice((page-1)*limit,page*limit), hasMore: page*limit < tiles.length }
}
