module.exports = {
  content: ['./mount.tsx', './components/*.tsx'],
  important: '#main-article-editor',
  corePlugins: { preflight: false },
  plugins: [require('daisyui'), require('@tailwindcss/typography')],
  daisyui: { themes: ['light'], logs: false },
}
