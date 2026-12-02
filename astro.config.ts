import { defineConfig } from 'astro/config'
import solid from '@astrojs/solid-js'

export default defineConfig({
  site: 'https://saiesh-archive.vercel.app',
  integrations: [solid()]
})
