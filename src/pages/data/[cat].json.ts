import type { APIRoute } from 'astro'
import animanga from '../../data/animanga.json'
import books from '../../data/books.json'
import movies from '../../data/movies.json'
import shows from '../../data/shows.json'

const data = { animanga, books, movies, shows }

export function getStaticPaths() {
  return Object.entries(data).map(([cat, entries]) => ({
    params: { cat },
    props: { entries }
  }))
}

export const GET: APIRoute = ({ props }) =>
  new Response(JSON.stringify((props as { entries: unknown }).entries), {
    headers: { 'content-type': 'application/json' }
  })
