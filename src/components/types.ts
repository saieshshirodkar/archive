export type CategoryId = 'books' | 'animanga' | 'movies' | 'shows'

export type Category = {
  id: CategoryId
  label: string
  singular: string
}

export type Entry = {
  id: number
  title: string
  author?: string
  rating_text: string
  cover_url: string
  year?: number
  date_watched?: string
  width: number
  height: number
}
