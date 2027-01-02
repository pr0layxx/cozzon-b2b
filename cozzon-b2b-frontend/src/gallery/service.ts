import { api, media } from '../data'

export type GalleryItem = {
  id: string
  type: 'image' | 'video'
  mediaUrl: string
  thumbnailUrl: string
  srcSet?: string
  posterIncludesPlay?: boolean
  altText: string
  focalPointX: number
  focalPointY: number
}
type Page = { items: GalleryItem[]; hasMore: boolean }
type Entry = Omit<GalleryItem,'mediaUrl'|'thumbnailUrl'|'srcSet'> & { mediaId: string; thumbnailId: string }

const requests = new Map<string, Promise<Page>>()
async function load(page: number, limit: number, featured: boolean): Promise<Page> {
  if (import.meta.env.DEV && new URLSearchParams(location.search).get('galleryDemo') === '1') {
    const { preview } = await import('../../dev-gallery/preview')
    return preview(page, limit)
  }
  const data: { items: Entry[]; hasMore: boolean } = await api(
    '/gallery?page=' + page + '&limit=' + limit + '&featured=' + featured
  )
  const items = data.items.map(entry => {
    const poster = media(entry.thumbnailId)
    return {
      ...entry, mediaUrl: media(entry.mediaId), thumbnailUrl: poster + '?thumb=640',
      srcSet: [320,640,960].map(size => poster + '?thumb=' + size + ' ' + size + 'w').join(', '),
    }
  })
  return {items, hasMore: data.hasMore}
}

// Share in-flight requests across mounts without caching unpublished content.
export function fetchGallery(page: number, limit: number, featured: boolean) {
  const key = [page, limit, featured].join(':')
  const existing = requests.get(key)
  if (existing) return existing
  const request = load(page,limit,featured).finally(() => requests.delete(key))
  requests.set(key,request)
  return request
}
