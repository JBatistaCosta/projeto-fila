/** @type {import('tailwindcss').Config} */
module.exports = {
  content: [
    './*.html',
    './index.html',
    './src/**/*.js',
    './*.js',
    './uiadmin/**/*.js',
  ],
  theme: {
    extend: {
      colors: {
        slate: {
          950: '#020617',
        }
      }
    },
  },
  plugins: [],
}
