/** @type {import('tailwindcss').Config} */
export default {
  content: ["./index.html", "./src/**/*.{js,ts,jsx,tsx}"],
  darkMode: "class",
  theme: {
    extend: {
      boxShadow: {
        soft: "0 30px 70px rgba(12, 16, 24, 0.18)"
      }
    }
  },
  plugins: []
};
