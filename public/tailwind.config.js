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
  safelist: [
    // Ring colors — timeline stepper (STATUS_ICONS)
    'ring-gray-300','ring-blue-300','ring-amber-300','ring-purple-300',
    'ring-green-300','ring-emerald-300','ring-red-300',
    // Backgrounds — status icons e badges
    'bg-gray-100','bg-amber-100','bg-purple-100','bg-emerald-100',
    // Text — status icons
    'text-gray-700','text-amber-700','text-purple-700','text-emerald-700',
    // Manchester priority badges
    'bg-red-600','bg-orange-500','bg-yellow-400','bg-green-500','bg-blue-500',
    // Border colors — kanban cards
    'border-l-red-500','border-l-orange-500','border-l-yellow-400',
    'border-l-green-500','border-l-blue-500',
  ],
  plugins: [],
}
